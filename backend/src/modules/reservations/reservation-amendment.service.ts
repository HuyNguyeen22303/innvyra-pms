import type { Env } from '../../config/env.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../shared/errors/app-error.js';
import { billingIdempotent } from '../billing/billing.idempotency.js';
import { Money, calculateBalance, roomCharge } from '../billing/billing.money.js';
import { idempotencyKey } from '../billing/billing.schema.js';
import { maxReservationMoney, type PricingService } from './pricing.service.js';
import { MS_PER_DAY, asDate, asDateOnly, dateRange, hotelToday } from './reservation.dates.js';
import { reservationDetail } from './reservation.mapper.js';
import { amendPreviewBody, amendReservationBody } from './reservation.schema.js';
import type {
  AmendPreviewInput,
  AmendReservationInput,
  PricedRoom,
  ReservationOperations,
  ReservationRepository,
  ReservationScope,
} from './reservation.types.js';

export class ReservationAmendmentService {
  constructor(
    private readonly repository: ReservationRepository,
    private readonly env: Pick<Env, 'RESERVATION_MAX_NIGHTS' | 'RESERVATION_MAX_ROOMS'>,
    private readonly pricing: PricingService,
    private readonly clock: () => Date,
  ) {}

  private async evaluateAmendment(
    repository: ReservationOperations,
    scope: ReservationScope,
    id: bigint,
    input: AmendPreviewInput,
  ) {
    const reservation = await repository.findForAmend(scope.hotelId, id);
    if (!reservation) throw new AppError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found');
    const hotel = await repository.hotel(scope.hotelId);
    if (!hotel) throw new AppError(404, 'HOTEL_NOT_FOUND', 'Hotel not found');
    const today = hotelToday(hotel.timezone, this.clock());
    const oldCheckIn = asDateOnly(reservation.checkInDate);
    const oldCheckOut = asDateOnly(reservation.checkOutDate);
    const newCheckInDate = asDate(input.checkInDate);
    const newCheckOutDate = asDate(input.checkOutDate);
    const newNightsCount = Math.round(
      (newCheckOutDate.getTime() - newCheckInDate.getTime()) / MS_PER_DAY,
    );
    const totalRequestedRooms = input.rooms.reduce((sum, line) => sum + line.quantity, 0);
    const pendingQrCount = await repository.pendingQrCount(scope.hotelId, id);

    let pendingPayments = 0;
    let currentNetCharges = new Money(0);
    let currentNetPaid = new Money(0);
    let currentOutstanding = new Money(0);
    if (reservation.folio) {
      const billing = repository.transactionBilling();
      pendingPayments = await billing.pendingPayments(scope.hotelId, reservation.folio.id);
      const ledger = await billing.ledger(scope.hotelId, reservation.folio.id);
      const balance = calculateBalance(ledger.items, ledger.payments);
      currentNetCharges = balance.netCharges;
      currentNetPaid = balance.netPaid;
      currentOutstanding = balance.outstandingBalance;
    }

    const signature = (
      rows: Array<{ roomTypeId: string; quantity: number; adults: number; children: number }>,
    ) =>
      rows
        .map((r) => `${r.roomTypeId}:${r.quantity}:${r.adults}:${r.children}`)
        .sort()
        .join('|');
    const existingGrouped = new Map<
      string,
      { adults: number; children: number; quantity: number }
    >();
    for (const room of reservation.rooms) {
      const key = `${room.roomTypeId.toString()}:${room.adults}:${room.children}`;
      const cur = existingGrouped.get(key);
      if (cur) cur.quantity++;
      else existingGrouped.set(key, { adults: room.adults, children: room.children, quantity: 1 });
    }
    const existingSig = [...existingGrouped.entries()]
      .map(([k, v]) => `${k.split(':')[0]}:${v.quantity}:${v.adults}:${v.children}`)
      .sort()
      .join('|');
    const requestedSig = signature(input.rooms);
    const datesChanged = input.checkInDate !== oldCheckIn || input.checkOutDate !== oldCheckOut;
    const roomsChanged = existingSig !== requestedSig;

    let blocking: { status: number; code: string; message: string } | null = null;
    const setBlocking = (status: number, code: string, message: string) => {
      if (!blocking) blocking = { status, code, message };
    };

    if (reservation.status !== 'CONFIRMED' || reservation.rooms.some((room) => room.stay !== null)) {
      setBlocking(
        409,
        'RESERVATION_CANNOT_BE_AMENDED',
        'Chỉ có thể sửa đơn đặt phòng đang ở trạng thái Đã xác nhận (chưa nhận phòng)',
      );
    }
    if (totalRequestedRooms > this.env.RESERVATION_MAX_ROOMS) {
      setBlocking(
        422,
        'RESERVATION_ROOM_LIMIT',
        `At most ${this.env.RESERVATION_MAX_ROOMS} rooms per reservation`,
      );
    }
    if (newNightsCount < 1 || newNightsCount > this.env.RESERVATION_MAX_NIGHTS) {
      setBlocking(
        422,
        'INVALID_DATE_RANGE',
        `Use 1–${this.env.RESERVATION_MAX_NIGHTS} nights`,
      );
    }
    if ((datesChanged || roomsChanged) && input.checkInDate < today) {
      setBlocking(
        422,
        'INVALID_DATE_RANGE',
        'Ngày nhận phòng mới không được nằm trong quá khứ',
      );
    }
    if (reservation.folio && reservation.folio.status !== 'OPEN') {
      setBlocking(409, 'FOLIO_NOT_OPEN', 'Folio đã đóng; không thể sửa đơn đặt phòng');
    } else if (reservation.folio && pendingPayments > 0) {
      setBlocking(
        409,
        'FOLIO_PENDING_ACTIVITY',
        'Cần xử lý giao dịch thanh toán đang chờ trên folio trước khi sửa đơn',
      );
    }

    const requestedTypeIds = input.rooms.map((line) => BigInt(line.roomTypeId));
    const types = await repository.roomTypes(scope.hotelId, requestedTypeIds);
    const typeMap = new Map(types.map((type) => [type.id.toString(), type]));
    const existingByType = new Map<string, typeof reservation.rooms>();
    for (const room of reservation.rooms) {
      const k = room.roomTypeId.toString();
      const bucket = existingByType.get(k) ?? [];
      bucket.push(room);
      existingByType.set(k, bucket);
    }

    for (const line of input.rooms) {
      const type = typeMap.get(line.roomTypeId);
      if (!type) throw new AppError(404, 'ROOM_TYPE_NOT_FOUND', 'Room type not found');
      const existingCount = existingByType.get(line.roomTypeId)?.length ?? 0;
      if (!type.isActive && (datesChanged || line.quantity > existingCount)) {
        setBlocking(409, 'ROOM_TYPE_INACTIVE', `Hạng phòng ${type.name} hiện không hoạt động`);
      }
      if (line.adults > type.maxAdults || line.children > type.maxChildren) {
        setBlocking(422, 'ROOM_CAPACITY_EXCEEDED', 'Guest count exceeds capacity per room');
      }
    }

    const availMap = await repository.availableByRoomType(
      scope.hotelId,
      requestedTypeIds,
      newCheckInDate,
      newCheckOutDate,
      reservation.id,
    );
    const availabilityByType = input.rooms.map((line) => {
      const type = typeMap.get(line.roomTypeId)!;
      const availableRooms = availMap.get(type.id) ?? 0;
      if ((datesChanged || roomsChanged) && availableRooms < line.quantity) {
        setBlocking(
          409,
          'INSUFFICIENT_AVAILABILITY',
          `Hạng phòng ${type.name} chỉ còn ${availableRooms} phòng trống trong khoảng ngày mới`,
        );
      }
      return {
        roomTypeId: line.roomTypeId,
        roomTypeName: type.name,
        requestedQuantity: line.quantity,
        availableRooms,
      };
    });

    const newDates = newNightsCount > 0 ? dateRange(newCheckInDate, newCheckOutDate) : [];
    const newDateKeys = new Set(newDates.map(asDateOnly));
    const consumedRoomIds = new Set<bigint>();
    const keptRoomUpdates: { reservationRoomId: bigint; adults: number; children: number }[] = [];
    const supersededRoomIds: bigint[] = [];
    const supersededNights: {
      nightId: bigint;
      folioItemId: bigint | null;
      creditAmount: Prisma.Decimal | null;
      description: string;
    }[] = [];
    const addedNightsToExistingRooms: {
      reservationRoomId: bigint;
      stayDate: Date;
      nightlyRate: Prisma.Decimal;
      folioAmount: Prisma.Decimal;
    }[] = [];
    const newRooms: (PricedRoom & { folioAmounts: Prisma.Decimal[] })[] = [];

    let newTotalAmount = new Prisma.Decimal(0);
    let folioDebitsAdded = new Money(0);
    let folioCreditsAdded = new Money(0);

    for (const line of input.rooms) {
      const type = typeMap.get(line.roomTypeId)!;
      const pool = existingByType.get(line.roomTypeId) ?? [];
      const keepCount = Math.min(line.quantity, pool.length);

      for (let idx = 0; idx < keepCount; idx++) {
        const oldRoom = pool[idx]!;
        consumedRoomIds.add(oldRoom.id);
        if (oldRoom.adults !== line.adults || oldRoom.children !== line.children) {
          keptRoomUpdates.push({
            reservationRoomId: oldRoom.id,
            adults: line.adults,
            children: line.children,
          });
        }
        const existingNightByDay = new Map<string, (typeof oldRoom.nights)[number]>();
        for (const night of oldRoom.nights) {
          const day = asDateOnly(night.stayDate);
          if (newDateKeys.has(day)) {
            existingNightByDay.set(day, night);
            newTotalAmount = newTotalAmount.add(night.nightlyRate);
          } else {
            const credit = night.folioItem ? new Prisma.Decimal(night.folioItem.amount) : null;
            supersededNights.push({
              nightId: night.id,
              folioItemId: night.folioItem?.id ?? null,
              creditAmount: credit,
              description: `Hoàn trừ đêm ${day} do sửa đơn ${reservation.confirmationCode}`.slice(
                0,
                2000,
              ),
            });
            if (credit && credit.gt(0)) folioCreditsAdded = folioCreditsAdded.add(credit);
          }
        }
        for (const stayDate of newDates) {
          const day = asDateOnly(stayDate);
          if (!existingNightByDay.has(day)) {
            const rate = this.pricing.nightlyRate(type);
            const folioAmount = roomCharge(rate);
            addedNightsToExistingRooms.push({
              reservationRoomId: oldRoom.id,
              stayDate,
              nightlyRate: rate,
              folioAmount,
            });
            newTotalAmount = newTotalAmount.add(rate);
            folioDebitsAdded = folioDebitsAdded.add(folioAmount);
          }
        }
      }

      for (let idx = keepCount; idx < line.quantity; idx++) {
        const rate = this.pricing.nightlyRate(type);
        const folioAmount = roomCharge(rate);
        newRooms.push({
          roomTypeId: type.id,
          adults: line.adults,
          children: line.children,
          nights: newDates.map((stayDate) => ({ stayDate, nightlyRate: rate })),
          folioAmounts: newDates.map(() => folioAmount),
        });
        newTotalAmount = newTotalAmount.add(rate.mul(newDates.length));
        folioDebitsAdded = folioDebitsAdded.add(folioAmount.mul(newDates.length));
      }
    }

    for (const oldRoom of reservation.rooms) {
      if (consumedRoomIds.has(oldRoom.id)) continue;
      supersededRoomIds.push(oldRoom.id);
      for (const night of oldRoom.nights) {
        const day = asDateOnly(night.stayDate);
        const credit = night.folioItem ? new Prisma.Decimal(night.folioItem.amount) : null;
        supersededNights.push({
          nightId: night.id,
          folioItemId: night.folioItem?.id ?? null,
          creditAmount: credit,
          description: `Hoàn trừ đêm ${day} do sửa đơn ${reservation.confirmationCode}`.slice(
            0,
            2000,
          ),
        });
        if (credit && credit.gt(0)) folioCreditsAdded = folioCreditsAdded.add(credit);
      }
    }

    if (newTotalAmount.greaterThan(maxReservationMoney)) {
      setBlocking(
        422,
        'RESERVATION_TOTAL_TOO_LARGE',
        'Reservation total exceeds the supported amount',
      );
    }
    const oldTotalAmount = new Prisma.Decimal(reservation.totalAmount);
    const priceDelta = newTotalAmount.sub(oldTotalAmount);
    const projectedNetCharges = reservation.folio
      ? currentNetCharges.add(folioDebitsAdded).sub(folioCreditsAdded)
      : new Money(0);
    const projectedOutstanding = reservation.folio
      ? projectedNetCharges.sub(currentNetPaid)
      : new Money(0);
    const requiresManagerApproval = Boolean(reservation.folio && projectedOutstanding.isNegative());
    if (requiresManagerApproval && !['ADMIN', 'MANAGER'].includes(scope.role)) {
      setBlocking(
        403,
        'AMENDMENT_REQUIRES_MANAGER',
        'Đơn đã nhận cọc vượt tổng tiền mới; cần Quản lý hoặc Admin duyệt để đối soát hoàn tiền',
      );
    }

    const cancelPendingQr =
      pendingQrCount > 0 && (datesChanged || roomsChanged || !priceDelta.isZero());

    return {
      reservation,
      oldCheckIn,
      oldCheckOut,
      oldTotalAmount,
      newTotalAmount,
      priceDelta,
      newCheckInDate,
      newCheckOutDate,
      newNightsCount,
      totalRequestedRooms,
      availabilityByType,
      supersededRoomIds,
      supersededNights,
      keptRoomUpdates,
      addedNightsToExistingRooms,
      newRooms,
      folioImpact: {
        hasFolio: Boolean(reservation.folio),
        currentNetCharges: currentNetCharges.toFixed(2),
        currentNetPaid: currentNetPaid.toFixed(2),
        currentOutstanding: currentOutstanding.toFixed(2),
        projectedNetCharges: projectedNetCharges.toFixed(2),
        projectedOutstanding: projectedOutstanding.toFixed(2),
        refundDue: projectedOutstanding.isNegative()
          ? projectedOutstanding.neg().toFixed(2)
          : '0.00',
      },
      requiresManagerApproval,
      pendingQrWillCancel: cancelPendingQr ? pendingQrCount : 0,
      cancelPendingQr,
      blocking: blocking as { status: number; code: string; message: string } | null,
    };
  }

  async amendPreview(scope: ReservationScope, id: bigint, raw: AmendPreviewInput) {
    const input = amendPreviewBody.parse(raw);
    return this.repository.snapshot(async (repository) => {
      const evaluated = await this.evaluateAmendment(repository, scope, id, input);
      return {
        eligible: evaluated.blocking === null,
        blockingCode: evaluated.blocking?.code ?? null,
        blockingMessage: evaluated.blocking?.message ?? null,
        requiresManagerApproval: evaluated.requiresManagerApproval,
        before: {
          checkInDate: evaluated.oldCheckIn,
          checkOutDate: evaluated.oldCheckOut,
          totalNights: Math.round(
            (evaluated.reservation.checkOutDate.getTime() -
              evaluated.reservation.checkInDate.getTime()) /
              MS_PER_DAY,
          ),
          totalRooms: evaluated.reservation.rooms.length,
          totalAmount: evaluated.oldTotalAmount.toFixed(2),
        },
        after: {
          checkInDate: input.checkInDate,
          checkOutDate: input.checkOutDate,
          totalNights: evaluated.newNightsCount,
          totalRooms: evaluated.totalRequestedRooms,
          totalAmount: evaluated.newTotalAmount.toFixed(2),
        },
        priceDelta: evaluated.priceDelta.toFixed(2),
        folioImpact: evaluated.folioImpact,
        pendingQrWillCancel: evaluated.pendingQrWillCancel,
        availabilityByType: evaluated.availabilityByType,
      };
    });
  }

  async amend(scope: ReservationScope, id: bigint, raw: AmendReservationInput, key?: string) {
    const input = amendReservationBody.parse(raw);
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
        'RESERVATION_AMEND',
        id,
        input,
        async () => {
          const evaluated = await this.evaluateAmendment(repository, scope, id, input);
          if (evaluated.blocking)
            throw new AppError(
              evaluated.blocking.status,
              evaluated.blocking.code,
              evaluated.blocking.message,
            );
          const { reservation, cancelledQrCount } = await repository.applyAmendment(
            scope.hotelId,
            scope.actorId,
            {
              reservationId: id,
              folioId: evaluated.reservation.folio?.id ?? null,
              checkInDate: evaluated.newCheckInDate,
              checkOutDate: evaluated.newCheckOutDate,
              bookingSource: input.bookingSource,
              notes: input.notes !== undefined ? input.notes : evaluated.reservation.notes,
              totalAmount: evaluated.newTotalAmount,
              supersededRoomIds: evaluated.supersededRoomIds,
              supersededNights: evaluated.supersededNights,
              keptRoomUpdates: evaluated.keptRoomUpdates,
              addedNightsToExistingRooms: evaluated.addedNightsToExistingRooms,
              newRooms: evaluated.newRooms,
              cancelPendingQr: evaluated.cancelPendingQr,
              reason: input.reason,
              changes: {
                oldCheckInDate: evaluated.oldCheckIn,
                newCheckInDate: input.checkInDate,
                oldCheckOutDate: evaluated.oldCheckOut,
                newCheckOutDate: input.checkOutDate,
                oldTotalRooms: evaluated.reservation.rooms.length,
                newTotalRooms: evaluated.totalRequestedRooms,
                oldTotalAmount: evaluated.oldTotalAmount.toFixed(2),
                newTotalAmount: evaluated.newTotalAmount.toFixed(2),
                priceDelta: evaluated.priceDelta.toFixed(2),
              },
            },
          );
          return {
            ...reservationDetail(reservation, scope.role),
            folioId: evaluated.reservation.folio?.id.toString() ?? null,
            cancelledQrCount,
          } as unknown as Prisma.InputJsonObject;
        },
      ),
    );
  }
}
