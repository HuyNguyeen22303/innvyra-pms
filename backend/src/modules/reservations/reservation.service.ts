import type { Env } from '../../config/env.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../shared/errors/app-error.js';
import { pageResult } from '../../shared/validation/room-input.js';
import { AvailabilityService } from './availability.service.js';
import { PricingService, maxReservationMoney } from './pricing.service.js';
import { asDate, asDateOnly, hotelToday } from './reservation.dates.js';
import {
  amendPreviewBody,
  amendReservationBody,
  createReservationBody,
  extendPreviewQuery,
  extendReservationBody,
} from './reservation.schema.js';
import { reservationDetail, reservationSummary } from './reservation.mapper.js';
import { BillingService } from '../billing/billing.service.js';
import { idempotencyKey } from '../billing/billing.schema.js';
import { Money, calculateBalance, roomCharge } from '../billing/billing.money.js';
import { billingIdempotent, requestHash } from '../billing/billing.idempotency.js';
import {
  reservationPermissions,
  type AmendPreviewInput,
  type AmendReservationInput,
  type CancelReservationInput,
  type CreateReservationInput,
  type ExtendPreviewQuery,
  type ExtendReservationInput,
  type NoShowReservationInput,
  type PricedRoom,
  type ReservationOperations,
  type ReservationQuery,
  type ReservationRepository,
  type ReservationScope,
} from './reservation.types.js';

const MS_PER_DAY = 86_400_000;

function dateRange(from: Date, until: Date): Date[] {
  const days = Math.round((until.getTime() - from.getTime()) / MS_PER_DAY);
  return Array.from({ length: Math.max(0, days) }, (_, index) => new Date(from.getTime() + index * MS_PER_DAY));
}

export class ReservationService {
  readonly availability: AvailabilityService;
  constructor(
    private readonly repository: ReservationRepository,
    private readonly env: Pick<Env, 'RESERVATION_MAX_NIGHTS' | 'RESERVATION_MAX_ROOMS'>,
    private readonly pricing = new PricingService(),
    private readonly clock: () => Date = () => new Date(),
  ) {
    this.availability = new AvailabilityService(repository, env, pricing);
  }
  private authorize(scope: ReservationScope, permission: 'read' | 'write') {
    if (!(reservationPermissions[permission] as readonly string[]).includes(scope.role))
      throw new AppError(403, 'FORBIDDEN', 'Forbidden');
  }
  async create(scope: ReservationScope, raw: CreateReservationInput, key?: string) {
    this.authorize(scope, 'write');
    const input = createReservationBody.parse(raw);
    if ((input.initialDeposit || key !== undefined) && !idempotencyKey.safeParse(key).success)
      throw new AppError(
        422,
        'INVALID_IDEMPOTENCY_KEY',
        'A valid Idempotency-Key is required when receiving a deposit',
      );
    if (input.rooms.reduce((sum, line) => sum + line.quantity, 0) > this.env.RESERVATION_MAX_ROOMS)
      throw new AppError(
        422,
        'RESERVATION_ROOM_LIMIT',
        `At most ${this.env.RESERVATION_MAX_ROOMS} rooms per reservation`,
      );
    return this.repository.withHotelLock(scope.hotelId, async (repository) => {
      const create = async () => {
        const dates = await this.availability.dates(
          repository,
          scope.hotelId,
          input.checkInDate,
          input.checkOutDate,
        );
        if (!(await repository.guest(scope.hotelId, BigInt(input.guestId))))
          throw new AppError(404, 'GUEST_NOT_FOUND', 'Guest not found');
        const types = await repository.roomTypes(
          scope.hotelId,
          input.rooms.map((line) => BigInt(line.roomTypeId)),
        );
        for (const line of input.rooms) {
          const type = types.find((row) => row.id === BigInt(line.roomTypeId));
          if (!type) throw new AppError(404, 'ROOM_TYPE_NOT_FOUND', 'Room type not found');
          if (!type.isActive)
            throw new AppError(409, 'ROOM_TYPE_INACTIVE', 'Room type is inactive');
          if (line.adults > type.maxAdults || line.children > type.maxChildren)
            throw new AppError(
              422,
              'ROOM_CAPACITY_EXCEEDED',
              'Guest count exceeds capacity per room',
            );
          if (
            (await this.availability.available(
              repository,
              scope.hotelId,
              type.id,
              asDate(input.checkInDate),
              asDate(input.checkOutDate),
            )) < line.quantity
          )
            throw new AppError(
              409,
              'INSUFFICIENT_AVAILABILITY',
              'Insufficient rooms for one or more nights',
            );
        }
        const priced = this.pricing.price(input.rooms, types, dates);
        const reservation = await repository.create(scope.hotelId, scope.actorId, {
          ...priced,
          guestId: BigInt(input.guestId),
          checkInDate: asDate(input.checkInDate),
          checkOutDate: asDate(input.checkOutDate),
          bookingSource: input.bookingSource,
          notes: input.notes ?? null,
        });
        let folioId: string | null = null,
          initialPaymentId: string | null = null;
        if (input.initialDeposit) {
          const billing = new BillingService(repository.transactionBilling());
          const folio = await billing.openFolio(scope, reservation.id);
          const payment = await billing.recordPayment(
            scope,
            BigInt(folio.id),
            {
              ...input.initialDeposit,
              paymentType: 'DEPOSIT',
            },
            requestHash(`reservation-deposit:${key!}`),
          );
          folioId = folio.id;
          initialPaymentId = payment.id;
        }
        if (key)
          await repository.transactionBilling().audit(scope, 'RESERVATION_CREATED', reservation.id);
        return { ...reservationDetail(reservation, scope.role), folioId, initialPaymentId };
      };
      return key
        ? billingIdempotent(
            repository.transactionBilling(),
            scope,
            key,
            'RESERVATION_CREATE',
            scope.hotelId,
            input,
            create,
          )
        : create();
    });
  }
  async list(scope: ReservationScope, query: ReservationQuery) {
    this.authorize(scope, 'read');
    if (scope.role === 'ACCOUNTANT' && (query.guestSearch || query.lookup))
      throw new AppError(403, 'FORBIDDEN', 'Guest name search is restricted to front desk staff');
    const { items, total } = await this.repository.list(scope.hotelId, query);
    return pageResult(items.map(reservationSummary), total, query);
  }
  async detail(scope: ReservationScope, id: bigint) {
    this.authorize(scope, 'read');
    const record = await this.repository.findById(scope.hotelId, id);
    if (!record) throw new AppError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found');
    return reservationDetail(record, scope.role);
  }
  async cancel(scope: ReservationScope, id: bigint, input: CancelReservationInput) {
    this.authorize(scope, 'write');
    return this.repository.withHotelLock(scope.hotelId, async (repository) => {
      const record = await repository.findById(scope.hotelId, id);
      if (!record) throw new AppError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found');
      if (record.status === 'CANCELLED') return { id: record.id.toString(), status: record.status };
      if (record.status !== 'CONFIRMED')
        throw new AppError(
          409,
          'RESERVATION_CANNOT_BE_CANCELLED',
          'Only confirmed reservations can be cancelled',
        );
      const cancelled = await repository.cancel(scope.hotelId, id, scope.actorId, input.reason);
      return { id: cancelled.id.toString(), status: cancelled.status };
    });
  }
  async noShow(scope: ReservationScope, id: bigint, input: NoShowReservationInput) {
    this.authorize(scope, 'write');
    return this.repository.withHotelLock(scope.hotelId, async (repository) => {
      const record = await repository.findById(scope.hotelId, id);
      if (!record) throw new AppError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found');
      if (record.status === 'NO_SHOW') return { id: record.id.toString(), status: record.status };
      if (record.status !== 'CONFIRMED')
        throw new AppError(
          409,
          'RESERVATION_CANNOT_BE_NO_SHOW',
          'Only confirmed reservations can be marked as no-show',
        );
      const hotel = await repository.hotel(scope.hotelId);
      if (!hotel) throw new AppError(404, 'HOTEL_NOT_FOUND', 'Hotel not found');
      if (asDateOnly(record.checkInDate) > hotelToday(hotel.timezone, this.clock()))
        throw new AppError(
          409,
          'INVALID_NO_SHOW_DATE',
          'Cannot mark a reservation as no-show before its arrival date',
        );
      const updated = await repository.noShow(scope.hotelId, id, scope.actorId, input.reason);
      return { id: updated.id.toString(), status: updated.status };
    });
  }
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
      const ledger = await repository.transactionBilling().ledger(scope.hotelId, reservation.folio.id);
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

    const totalNewNights = Math.round((newCheckOut.getTime() - reservation.checkInDate.getTime()) / MS_PER_DAY);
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
      setBlocking(422, 'RESERVATION_TOTAL_TOO_LARGE', 'Reservation total exceeds the supported amount');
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
    this.authorize(scope, 'write');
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
    this.authorize(scope, 'write');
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
    const newNightsCount = Math.round((newCheckOutDate.getTime() - newCheckInDate.getTime()) / MS_PER_DAY);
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

    const signature = (rows: Array<{ roomTypeId: string; quantity: number; adults: number; children: number }>) =>
      rows
        .map((r) => `${r.roomTypeId}:${r.quantity}:${r.adults}:${r.children}`)
        .sort()
        .join('|');
    const existingGrouped = new Map<string, { adults: number; children: number; quantity: number }>();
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
              description: `Hoàn trừ đêm ${day} do sửa đơn ${reservation.confirmationCode}`.slice(0, 2000),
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
          description: `Hoàn trừ đêm ${day} do sửa đơn ${reservation.confirmationCode}`.slice(0, 2000),
        });
        if (credit && credit.gt(0)) folioCreditsAdded = folioCreditsAdded.add(credit);
      }
    }

    if (newTotalAmount.greaterThan(maxReservationMoney)) {
      setBlocking(422, 'RESERVATION_TOTAL_TOO_LARGE', 'Reservation total exceeds the supported amount');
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
        refundDue: projectedOutstanding.isNegative() ? projectedOutstanding.neg().toFixed(2) : '0.00',
      },
      requiresManagerApproval,
      pendingQrWillCancel: cancelPendingQr ? pendingQrCount : 0,
      cancelPendingQr,
      blocking: blocking as { status: number; code: string; message: string } | null,
    };
  }
  async amendPreview(scope: ReservationScope, id: bigint, raw: AmendPreviewInput) {
    this.authorize(scope, 'write');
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
  async amend(
    scope: ReservationScope,
    id: bigint,
    raw: AmendReservationInput,
    key?: string,
  ) {
    this.authorize(scope, 'write');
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
