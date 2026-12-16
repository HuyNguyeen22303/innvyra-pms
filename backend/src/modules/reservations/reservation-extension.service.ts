import type { Env } from '../../config/env.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../shared/errors/app-error.js';
import { billingIdempotent } from '../billing/billing.idempotency.js';
import { Money, calculateBalance, roomCharge } from '../billing/billing.money.js';
import { idempotencyKey } from '../billing/billing.schema.js';
import type { AvailabilityService } from './availability.service.js';
import { maxReservationMoney, type PricingService } from './pricing.service.js';
import { MS_PER_DAY, asDate, asDateOnly, dateRange, hotelToday } from './reservation.dates.js';
import { reservationDetail } from './reservation.mapper.js';
import { extendPreviewQuery, extendReservationBody } from './reservation.schema.js';
import type {
  ExtendPreviewQuery,
  ExtendReservationInput,
  ReservationOperations,
  ReservationRepository,
  ReservationScope,
} from './reservation.types.js';

export class ReservationExtensionService {
  constructor(
    private readonly repository: ReservationRepository,
    private readonly env: Pick<Env, 'RESERVATION_MAX_NIGHTS' | 'RESERVATION_MAX_ROOMS'>,
    private readonly availability: AvailabilityService,
    private readonly pricing: PricingService,
    private readonly clock: () => Date,
  ) {}

  private async evaluateExtension(
    repository: ReservationOperations,
    scope: ReservationScope,
    id: bigint,
    newCheckOutDateStr: string,
  ) {
    const reservation = await repository.findForExtend(scope.hotelId, id);
    if (!reservation) throw new AppError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found');
    const hotel = await repository.hotel(scope.hotelId);
    if (!hotel) throw new AppError(404, 'HOTEL_NOT_FOUND', 'Hotel not found');
    const today = hotelToday(hotel.timezone, this.clock());
    const todayDate = asDate(today);
    const oldCheckIn = asDateOnly(reservation.checkInDate);
    const oldCheckOut = asDateOnly(reservation.checkOutDate);
    const newCheckOut = asDate(newCheckOutDateStr);
    let currentOutstanding = new Money(0);
    let currentNetCharges = new Money(0);
    let currentNetPaid = new Money(0);
    if (reservation.folio) {
      const ledger = await repository
        .transactionBilling()
        .ledger(scope.hotelId, reservation.folio.id);
      const balance = calculateBalance(ledger.items, ledger.payments);
      currentOutstanding = balance.outstandingBalance;
      currentNetCharges = balance.netCharges;
      currentNetPaid = balance.netPaid;
    }

    let blocking: { status: number; code: string; message: string } | null = null;
    const setBlocking = (status: number, code: string, message: string) => {
      if (!blocking) blocking = { status, code, message };
    };

    if (
      reservation.status !== 'CHECKED_IN' ||
      !reservation.rooms.length ||
      reservation.rooms.some((room) => room.stay?.status !== 'CHECKED_IN' || !room.stay.occupancy)
    ) {
      setBlocking(
        409,
        'EXTENSION_NOT_ALLOWED',
        'Chỉ hỗ trợ gia hạn khi đơn đang lưu trú và tất cả phòng trong đơn vẫn đang ở',
      );
    }
    if (!reservation.folio || reservation.folio.status !== 'OPEN') {
      setBlocking(409, 'FOLIO_NOT_OPEN', 'Folio đã đóng hoặc chưa mở; không thể gia hạn');
    }

    const totalNewNights = Math.round(
      (newCheckOut.getTime() - reservation.checkInDate.getTime()) / MS_PER_DAY,
    );
    if (newCheckOutDateStr <= oldCheckOut) {
      setBlocking(422, 'INVALID_DATE_RANGE', 'Ngày trả phòng mới phải sau ngày trả phòng hiện tại');
    } else if (newCheckOutDateStr <= today) {
      setBlocking(
        422,
        'INVALID_DATE_RANGE',
        'Ngày trả phòng mới phải sau ngày vận hành hiện tại của khách sạn',
      );
    } else if (totalNewNights > this.env.RESERVATION_MAX_NIGHTS) {
      setBlocking(
        422,
        'INVALID_DATE_RANGE',
        `Tổng số đêm lưu trú không được vượt quá ${this.env.RESERVATION_MAX_NIGHTS} đêm`,
      );
    }

    const addedDates =
      newCheckOutDateStr > oldCheckOut ? dateRange(reservation.checkOutDate, newCheckOut) : [];
    const typeCounts = new Map<bigint, number>();
    for (const room of reservation.rooms) {
      typeCounts.set(room.roomTypeId, (typeCounts.get(room.roomTypeId) ?? 0) + 1);
    }
    const types = await repository.roomTypes(scope.hotelId, [...typeCounts.keys()]);
    const typeMap = new Map(types.map((type) => [type.id, type]));

    for (const [typeId, needed] of typeCounts) {
      const type = typeMap.get(typeId);
      if (!type || !type.isActive) {
        setBlocking(409, 'ROOM_TYPE_INACTIVE', 'Hạng phòng không còn hoạt động để gia hạn');
        continue;
      }
      if (addedDates.length) {
        const available = await this.availability.available(
          repository,
          scope.hotelId,
          typeId,
          reservation.checkOutDate,
          newCheckOut,
        );
        if (available < needed) {
          setBlocking(
            409,
            'INSUFFICIENT_AVAILABILITY',
            `Hạng phòng ${type.name} không đủ phòng trống cho các đêm gia hạn`,
          );
        }
      }
    }

    const roomChecks: Array<{
      reservationRoomId: string;
      roomId: string | null;
      roomNumber: string | null;
      roomTypeName: string;
      eligible: boolean;
      code: string | null;
      message: string | null;
    }> = [];
    const nightsToWrite: {
      reservationRoomId: bigint;
      stayDate: Date;
      nightlyRate: Prisma.Decimal;
      folioAmount: Prisma.Decimal;
    }[] = [];
    const nightlyBreakdown: Array<{
      reservationRoomId: string;
      roomNumber: string | null;
      roomTypeName: string;
      stayDate: string;
      nightlyRate: string;
    }> = [];

    let addedAmount = new Prisma.Decimal(0);
    let addedFolioDebit = new Money(0);

    for (const room of reservation.rooms) {
      const currentRoom = room.stay?.currentRoom ?? null;
      let checkCode: string | null = null;
      let checkMessage: string | null = null;
      if (addedDates.length) {
        if (!currentRoom || !currentRoom.isActive || currentRoom.physicalStatus !== 'ACTIVE') {
          checkCode = 'ROOM_UNAVAILABLE';
          checkMessage = `Phòng ${currentRoom ? `#${currentRoom.roomNumber}` : ''} hiện không khả dụng để gia hạn`;
        } else {
          const maint = await repository.roomMaintenanceConflict(
            scope.hotelId,
            currentRoom.id,
            reservation.checkOutDate,
            newCheckOut,
            todayDate,
          );
          if (maint) {
            checkCode = 'ROOM_UNDER_MAINTENANCE';
            checkMessage = `Phòng #${currentRoom.roomNumber} có lịch bảo trì trùng khoảng gia hạn; hãy đổi phòng trước khi gia hạn`;
          } else {
            const assign = await repository.roomAssignmentConflict(
              scope.hotelId,
              currentRoom.id,
              room.id,
              reservation.checkOutDate,
              newCheckOut,
            );
            if (assign) {
              checkCode = 'ROOM_UNAVAILABLE';
              checkMessage = `Phòng #${currentRoom.roomNumber} đã được giữ cho đơn ${assign.reservation.confirmationCode}; hãy đổi phòng trước khi gia hạn`;
            }
          }
        }
      }
      if (checkCode && checkMessage) {
        setBlocking(409, checkCode, checkMessage);
      }
      roomChecks.push({
        reservationRoomId: room.id.toString(),
        roomId: currentRoom?.id.toString() ?? null,
        roomNumber: currentRoom?.roomNumber ?? null,
        roomTypeName: room.roomType.name,
        eligible: checkCode === null,
        code: checkCode,
        message: checkMessage,
      });

      const type = typeMap.get(room.roomTypeId);
      if (type && addedDates.length) {
        const rate = this.pricing.nightlyRate(type);
        const folioAmount = roomCharge(rate);
        for (const stayDate of addedDates) {
          nightsToWrite.push({
            reservationRoomId: room.id,
            stayDate,
            nightlyRate: rate,
            folioAmount,
          });
          nightlyBreakdown.push({
            reservationRoomId: room.id.toString(),
            roomNumber: currentRoom?.roomNumber ?? null,
            roomTypeName: room.roomType.name,
            stayDate: asDateOnly(stayDate),
            nightlyRate: rate.toFixed(2),
          });
          addedAmount = addedAmount.add(rate);
          addedFolioDebit = addedFolioDebit.add(folioAmount);
        }
      }
    }

    const oldTotalAmount = new Prisma.Decimal(reservation.totalAmount);
    const newTotalAmount = oldTotalAmount.add(addedAmount);
    if (newTotalAmount.greaterThan(maxReservationMoney)) {
      setBlocking(
        422,
        'RESERVATION_TOTAL_TOO_LARGE',
        'Reservation total exceeds the supported amount',
      );
    }

    const projectedNetCharges = currentNetCharges.add(addedFolioDebit);
    const projectedOutstanding = projectedNetCharges.sub(currentNetPaid);

    return {
      reservation,
      oldCheckIn,
      oldCheckOut,
      newCheckOut,
      newCheckOutDate: newCheckOutDateStr,
      addedNights: addedDates.length,
      oldTotalAmount,
      addedAmount,
      newTotalAmount,
      currentOutstanding,
      projectedOutstanding,
      roomChecks,
      nightlyBreakdown,
      nightsToWrite,
      blocking: blocking as { status: number; code: string; message: string } | null,
    };
  }

  async extendPreview(scope: ReservationScope, id: bigint, rawQuery: ExtendPreviewQuery) {
    const query = extendPreviewQuery.parse(rawQuery);
    return this.repository.snapshot(async (repository) => {
      const evaluated = await this.evaluateExtension(repository, scope, id, query.newCheckOutDate);
      return {
        eligible: evaluated.blocking === null,
        blockingCode: evaluated.blocking?.code ?? null,
        blockingMessage: evaluated.blocking?.message ?? null,
        checkInDate: evaluated.oldCheckIn,
        oldCheckOutDate: evaluated.oldCheckOut,
        newCheckOutDate: evaluated.newCheckOutDate,
        addedNights: evaluated.addedNights,
        oldTotalAmount: evaluated.oldTotalAmount.toFixed(2),
        addedAmount: evaluated.addedAmount.toFixed(2),
        newTotalAmount: evaluated.newTotalAmount.toFixed(2),
        currentOutstanding: evaluated.currentOutstanding.toFixed(2),
        projectedOutstanding: evaluated.projectedOutstanding.toFixed(2),
        roomChecks: evaluated.roomChecks,
        nightlyBreakdown: evaluated.nightlyBreakdown,
      };
    });
  }

  async extend(
    scope: ReservationScope,
    id: bigint,
    raw: ExtendReservationInput,
    key?: string,
  ) {
    const input = extendReservationBody.parse(raw);
    if (!idempotencyKey.safeParse(key).success)
      throw new AppError(
        422,
        'INVALID_IDEMPOTENCY_KEY',
        'Idempotency-Key must contain 8-128 permitted ASCII characters',
      );
    return this.repository.withHotelLock(scope.hotelId, (repository) =>
      billingIdempotent(
        repository.transactionBilling(),
        scope,
        key!,
        'RESERVATION_EXTEND',
        id,
        input,
        async () => {
          const evaluated = await this.evaluateExtension(
            repository,
            scope,
            id,
            input.newCheckOutDate,
          );
          if (evaluated.blocking)
            throw new AppError(
              evaluated.blocking.status,
              evaluated.blocking.code,
              evaluated.blocking.message,
            );
          const updated = await repository.applyExtension(scope.hotelId, scope.actorId, {
            reservationId: id,
            folioId: evaluated.reservation.folio!.id,
            newCheckOutDate: evaluated.newCheckOut,
            newTotalAmount: evaluated.newTotalAmount,
            nights: evaluated.nightsToWrite,
            reason: input.reason,
            changes: {
              oldCheckOutDate: evaluated.oldCheckOut,
              newCheckOutDate: evaluated.newCheckOutDate,
              addedNights: evaluated.addedNights,
              oldTotalAmount: evaluated.oldTotalAmount.toFixed(2),
              addedAmount: evaluated.addedAmount.toFixed(2),
              newTotalAmount: evaluated.newTotalAmount.toFixed(2),
            },
          });
          return {
            ...reservationDetail(updated, scope.role),
            folioId: evaluated.reservation.folio!.id.toString(),
            addedNights: evaluated.addedNights,
            addedAmount: evaluated.addedAmount.toFixed(2),
          } as unknown as Prisma.InputJsonObject;
        },
      ),
    );
  }
}
