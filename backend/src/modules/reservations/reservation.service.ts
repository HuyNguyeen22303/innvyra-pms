import type { Env } from '../../config/env.js';
import { AppError } from '../../shared/errors/app-error.js';
import { pageResult } from '../../shared/validation/room-input.js';
import { billingIdempotent, requestHash } from '../billing/billing.idempotency.js';
import { idempotencyKey } from '../billing/billing.schema.js';
import { BillingService } from '../billing/billing.service.js';
import { AvailabilityService } from './availability.service.js';
import { PricingService } from './pricing.service.js';
import { ReservationAmendmentService } from './reservation-amendment.service.js';
import { ReservationExtensionService } from './reservation-extension.service.js';
import { asDate, asDateOnly, hotelToday } from './reservation.dates.js';
import { reservationDetail, reservationSummary } from './reservation.mapper.js';
import { createReservationBody } from './reservation.schema.js';
import {
  reservationPermissions,
  type AmendPreviewInput,
  type AmendReservationInput,
  type CancelReservationInput,
  type CreateReservationInput,
  type ExtendPreviewQuery,
  type ExtendReservationInput,
  type NoShowReservationInput,
  type ReservationQuery,
  type ReservationRepository,
  type ReservationScope,
} from './reservation.types.js';

export class ReservationService {
  readonly availability: AvailabilityService;
  private readonly extensions: ReservationExtensionService;
  private readonly amendments: ReservationAmendmentService;

  constructor(
    private readonly repository: ReservationRepository,
    private readonly env: Pick<Env, 'RESERVATION_MAX_NIGHTS' | 'RESERVATION_MAX_ROOMS'>,
    private readonly pricing = new PricingService(),
    private readonly clock: () => Date = () => new Date(),
  ) {
    this.availability = new AvailabilityService(repository, env, pricing);
    this.extensions = new ReservationExtensionService(
      repository,
      env,
      this.availability,
      pricing,
      clock,
    );
    this.amendments = new ReservationAmendmentService(repository, env, pricing, clock);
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

  async extendPreview(scope: ReservationScope, id: bigint, rawQuery: ExtendPreviewQuery) {
    this.authorize(scope, 'write');
    return this.extensions.extendPreview(scope, id, rawQuery);
  }

  async extend(scope: ReservationScope, id: bigint, raw: ExtendReservationInput, key?: string) {
    this.authorize(scope, 'write');
    return this.extensions.extend(scope, id, raw, key);
  }

  async amendPreview(scope: ReservationScope, id: bigint, raw: AmendPreviewInput) {
    this.authorize(scope, 'write');
    return this.amendments.amendPreview(scope, id, raw);
  }

  async amend(scope: ReservationScope, id: bigint, raw: AmendReservationInput, key?: string) {
    this.authorize(scope, 'write');
    return this.amendments.amend(scope, id, raw, key);
  }
}
