import { setTimeout as delay } from 'node:timers/promises';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';
import { AppError } from '../../shared/errors/app-error.js';
import { availableByRoomType, inventoryNights, sellableRoomWhere } from './inventory.repository.js';
import { asDate, asDateOnly } from './reservation.dates.js';
import { generateReservationCode } from './reservation-code.js';
import { PrismaBillingRepository } from '../billing/billing.repository.js';
import type {
  ApplyAmendmentWrite,
  ApplyExtensionWrite,
  ReservationOperations,
  ReservationQuery,
  ReservationWrite,
} from './reservation.types.js';

export const summaryInclude = {
  bookerGuest: { select: { id: true, fullName: true } },
  _count: { select: { rooms: { where: { supersededAt: null } } } },
} as const;
export const detailInclude = {
  ...summaryInclude,
  creator: { select: { id: true, fullName: true } },
  canceller: { select: { id: true, fullName: true } },
  rooms: {
    where: { supersededAt: null },
    orderBy: { id: 'asc' },
    include: {
      stay: { select: { id: true, status: true, actualCheckinAt: true, actualCheckoutAt: true } },
      roomType: { select: { id: true, name: true, code: true } },
      nights: { where: { supersededAt: null }, orderBy: { stayDate: 'asc' } },
    },
  },
  audits: {
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: { actor: { select: { id: true, fullName: true } } },
  },
} satisfies Prisma.ReservationInclude;
export class PrismaReservationRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly tx?: Prisma.TransactionClient,
  ) {}
  private get db() {
    return this.tx ?? this.prisma;
  }
  transactionBilling() {
    if (!this.tx) throw new Error('Billing requires the active hotel transaction');
    return new PrismaBillingRepository(this.prisma, this.tx);
  }
  async withHotelLock<T>(
    hotelId: bigint,
    action: (repository: ReservationOperations) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            // Same first lock as Room, RoomType and Guest writes; no multi-type lock inversion.
            const rows = await tx.$queryRaw<
              { id: bigint }[]
            >`SELECT id FROM hotels WHERE id = ${hotelId} FOR UPDATE`;
            if (!rows.length) throw new AppError(404, 'HOTEL_NOT_FOUND', 'Hotel not found');
            return action(new PrismaReservationRepository(this.prisma, tx));
          },
          { isolationLevel: 'ReadCommitted', maxWait: 5000, timeout: 20000 },
        );
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
          // Retry the entire rolled-back transaction, including reads and generated code.
          if (['P2034', 'P2002'].includes(error.code) && attempt < 2) {
            await delay(25 * (attempt + 1));
            continue;
          }
          if (['P2034', 'P2002', 'P2003', 'P2028'].includes(error.code))
            throw new AppError(
              409,
              'RESERVATION_CONFLICT',
              'Reservation conflict; refresh and retry',
            );
          if (error.code === 'P2025')
            throw new AppError(
              409,
              'RESERVATION_STATUS_CHANGED',
              'Reservation status changed; refresh and retry',
            );
        }
        throw error;
      }
    }
  }
  snapshot<T>(action: (repository: ReservationOperations) => Promise<T>) {
    return this.prisma.$transaction(
      (tx) => action(new PrismaReservationRepository(this.prisma, tx)),
      { isolationLevel: 'RepeatableRead', timeout: 20000 },
    );
  }
  async hotel(hotelId: bigint) {
    return this.db.hotel.findUnique({ where: { id: hotelId }, select: { timezone: true } });
  }
  async guest(hotelId: bigint, id: bigint) {
    return this.db.guest.findFirst({
      where: { id, hotelId, deletedAt: null },
      select: { id: true },
    });
  }
  async roomTypes(hotelId: bigint, ids?: bigint[]) {
    return this.db.roomType.findMany({
      where: { hotelId, ...(ids ? { id: { in: ids } } : { isActive: true }) },
      orderBy: { id: 'asc' },
    });
  }
  async capacity(hotelId: bigint, roomTypeId: bigint) {
    return this.db.room.count({
      where: { hotelId, roomTypeId, ...sellableRoomWhere },
    });
  }
  async occupied(
    hotelId: bigint,
    roomTypeId: bigint,
    from: Date,
    until: Date,
    excludeReservationId?: bigint,
  ) {
    return inventoryNights(this.db, hotelId, roomTypeId, from, until, excludeReservationId);
  }
  availableByRoomType(
    hotelId: bigint,
    typeIds: bigint[],
    from: Date,
    until: Date,
    excludeReservationId?: bigint,
  ) {
    return availableByRoomType(this.db, hotelId, typeIds, from, until, excludeReservationId);
  }
  async findById(hotelId: bigint, id: bigint) {
    return this.db.reservation.findFirst({ where: { id, hotelId }, include: detailInclude });
  }
  async list(hotelId: bigint, query: ReservationQuery) {
    const where: Prisma.ReservationWhereInput = {
      hotelId,
      ...(query.search ? { confirmationCode: { contains: query.search } } : {}),
      ...(query.guestId ? { bookerGuestId: BigInt(query.guestId) } : {}),
      ...(query.guestSearch ? { bookerGuest: { fullName: { contains: query.guestSearch } } } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.eligibleForService
        ? {
            AND: [{ status: { in: ['CHECKED_IN', 'PARTIALLY_CHECKED_IN'] } }],
            rooms: { some: { stay: { status: 'CHECKED_IN' } } },
          }
        : {}),
      ...(query.lookup
        ? {
            OR: [
              { confirmationCode: { contains: query.lookup } },
              { bookerGuest: { fullName: { contains: query.lookup } } },
            ],
          }
        : {}),
      ...(query.checkInDate ? { checkInDate: asDate(query.checkInDate) } : {}),
      ...(query.checkOutDate ? { checkOutDate: asDate(query.checkOutDate) } : {}),
      ...(query.bookingSource ? { bookingSource: query.bookingSource } : {}),
    };
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.reservation.findMany({
          where,
          include: summaryInclude,
          orderBy: [{ [query.sortBy]: query.sortOrder }, { id: 'asc' }],
          skip: (query.page - 1) * query.limit,
          take: query.limit,
        }),
        this.prisma.reservation.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items, total };
  }
  async create(hotelId: bigint, actorId: bigint, input: ReservationWrite) {
    return this.db.reservation.create({
      data: {
        hotelId,
        createdBy: actorId,
        bookerGuestId: input.guestId,
        confirmationCode: generateReservationCode(),
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        status: 'CONFIRMED',
        bookingSource: input.bookingSource,
        totalAmount: input.totalAmount,
        currency: 'VND',
        notes: input.notes,
        rooms: {
          create: input.rooms.map(
            (room): Prisma.ReservationRoomUncheckedCreateWithoutReservationInput => ({
              roomTypeId: room.roomTypeId,
              adults: room.adults,
              children: room.children,
              nights: { create: room.nights },
            }),
          ),
        },
      },
      include: detailInclude,
    });
  }
  async cancel(hotelId: bigint, id: bigint, actorId: bigint, reason: string) {
    // Updating status atomically releases every night; snapshots and financial history survive.
    const reservation = await this.db.reservation.update({
      where: { id, hotelId, status: 'CONFIRMED' },
      data: {
        status: 'CANCELLED',
        cancellationReason: reason,
        cancelledAt: new Date(),
        cancelledBy: actorId,
      },
      include: detailInclude,
    });
    await this.db.paymentRequest.updateMany({
      where: { hotelId, reservationId: id, status: 'PENDING', paymentType: 'DEPOSIT' },
      data: { status: 'CANCELLED', cancelledReason: 'Đơn đặt phòng đã hủy' },
    });
    return reservation;
  }
  async noShow(hotelId: bigint, id: bigint, actorId: bigint, reason: string) {
    // Same atomic inventory release as cancel; records NO_SHOW instead and preserves audit trail.
    const reservation = await this.db.reservation.update({
      where: { id, hotelId, status: 'CONFIRMED' },
      data: {
        status: 'NO_SHOW',
        cancellationReason: reason,
        cancelledAt: new Date(),
        cancelledBy: actorId,
      },
      include: detailInclude,
    });
    await this.db.paymentRequest.updateMany({
      where: { hotelId, reservationId: id, status: 'PENDING', paymentType: 'DEPOSIT' },
      data: { status: 'CANCELLED', cancelledReason: 'Khách không đến' },
    });
    return reservation;
  }
  async findForExtend(hotelId: bigint, id: bigint) {
    return this.db.reservation.findFirst({
      where: { id, hotelId },
      include: {
        folio: { select: { id: true, status: true, currency: true } },
        rooms: {
          where: { supersededAt: null },
          orderBy: { id: 'asc' },
          include: {
            roomType: true,
            nights: { where: { supersededAt: null }, orderBy: { stayDate: 'asc' } },
            stay: {
              include: {
                occupancy: true,
                currentRoom: {
                  select: {
                    id: true,
                    roomNumber: true,
                    floorNumber: true,
                    isActive: true,
                    physicalStatus: true,
                  },
                },
              },
            },
          },
        },
      },
    });
  }
  async findForAmend(hotelId: bigint, id: bigint) {
    return this.db.reservation.findFirst({
      where: { id, hotelId },
      include: {
        folio: { select: { id: true, status: true, currency: true } },
        rooms: {
          where: { supersededAt: null },
          orderBy: { id: 'asc' },
          include: {
            roomType: true,
            stay: { select: { id: true, status: true } },
            nights: {
              where: { supersededAt: null },
              orderBy: { stayDate: 'asc' },
              include: { folioItem: { select: { id: true, amount: true } } },
            },
          },
        },
      },
    });
  }
  async pendingQrCount(hotelId: bigint, reservationId: bigint) {
    return this.db.paymentRequest.count({
      where: { hotelId, reservationId, status: 'PENDING' },
    });
  }
  async roomMaintenanceConflict(
    hotelId: bigint,
    roomId: bigint,
    from: Date,
    until: Date,
    today: Date,
  ) {
    return this.db.maintenanceBlock.findFirst({
      where: {
        hotelId,
        roomId,
        OR: [
          { status: 'ACTIVE' },
          { status: 'SCHEDULED', startDate: { lte: today } },
          { status: 'SCHEDULED', startDate: { lt: until }, endDate: { gt: from } },
        ],
      },
      select: { id: true, startDate: true, endDate: true, status: true },
    });
  }
  async roomAssignmentConflict(
    hotelId: bigint,
    roomId: bigint,
    excludeReservationRoomId: bigint,
    from: Date,
    until: Date,
  ) {
    return this.db.reservationRoom.findFirst({
      where: {
        hotelId,
        roomId,
        supersededAt: null,
        id: { not: excludeReservationRoomId },
        OR: [{ stay: { is: null } }, { stay: { is: { status: 'CHECKED_IN' } } }],
        reservation: {
          hotelId,
          status: { in: ['CONFIRMED', 'PARTIALLY_CHECKED_IN', 'CHECKED_IN'] },
          checkInDate: { lt: until },
          checkOutDate: { gt: from },
        },
      },
      select: {
        id: true,
        reservation: { select: { confirmationCode: true, checkInDate: true, checkOutDate: true } },
      },
    });
  }
  async applyExtension(hotelId: bigint, actorId: bigint, write: ApplyExtensionWrite) {
    await this.db.reservation.update({
      where: { id: write.reservationId, hotelId, status: 'CHECKED_IN' },
      data: { checkOutDate: write.newCheckOutDate, totalAmount: write.newTotalAmount },
    });
    for (const night of write.nights) {
      const created = await this.db.reservationRoomNight.create({
        data: {
          reservationRoomId: night.reservationRoomId,
          stayDate: night.stayDate,
          nightlyRate: night.nightlyRate,
          activeSlot: 1,
        },
      });
      await this.db.folioItem.create({
        data: {
          hotelId,
          folioId: write.folioId,
          entryType: 'DEBIT',
          sourceType: 'ROOM_NIGHT',
          sourceId: created.id,
          roomNightId: created.id,
          amount: night.folioAmount,
          description: `Reservation room ${night.reservationRoomId}, ${asDateOnly(night.stayDate)}`,
          createdBy: actorId,
        },
      });
    }
    await this.db.reservationAuditLog.create({
      data: {
        hotelId,
        reservationId: write.reservationId,
        actorId,
        action: 'EXTENDED',
        reason: write.reason,
        changes: write.changes,
      },
    });
    await this.db.billingAuditLog.create({
      data: {
        hotelId,
        actorId,
        action: 'STAY_EXTENDED',
        entityId: write.folioId,
        reason: write.reason,
      },
    });
    return (await this.findById(hotelId, write.reservationId))!;
  }
  async applyAmendment(hotelId: bigint, actorId: bigint, write: ApplyAmendmentWrite) {
    const now = new Date();
    if (write.supersededNights.length) {
      await this.db.reservationRoomNight.updateMany({
        where: {
          id: { in: write.supersededNights.map((night) => night.nightId) },
          supersededAt: null,
        },
        data: { supersededAt: now, activeSlot: null },
      });
    }
    if (write.supersededRoomIds.length) {
      await this.db.reservationRoom.updateMany({
        where: {
          hotelId,
          reservationId: write.reservationId,
          id: { in: write.supersededRoomIds },
          supersededAt: null,
        },
        data: { supersededAt: now },
      });
    }
    let touchedFolio = false;
    if (write.folioId !== null) {
      for (const item of write.supersededNights) {
        if (item.folioItemId !== null && item.creditAmount !== null && item.creditAmount.gt(0)) {
          await this.db.folioItem.create({
            data: {
              hotelId,
              folioId: write.folioId,
              entryType: 'CREDIT',
              sourceType: 'MANUAL_ADJUSTMENT',
              amount: item.creditAmount,
              description: item.description,
              relatedItemId: item.folioItemId,
              createdBy: actorId,
            },
          });
          touchedFolio = true;
        }
      }
    }
    for (const roomUpdate of write.keptRoomUpdates) {
      await this.db.reservationRoom.update({
        where: { id: roomUpdate.reservationRoomId, hotelId },
        data: { adults: roomUpdate.adults, children: roomUpdate.children },
      });
    }
    for (const night of write.addedNightsToExistingRooms) {
      const created = await this.db.reservationRoomNight.create({
        data: {
          reservationRoomId: night.reservationRoomId,
          stayDate: night.stayDate,
          nightlyRate: night.nightlyRate,
          activeSlot: 1,
        },
      });
      if (write.folioId !== null) {
        await this.db.folioItem.create({
          data: {
            hotelId,
            folioId: write.folioId,
            entryType: 'DEBIT',
            sourceType: 'ROOM_NIGHT',
            sourceId: created.id,
            roomNightId: created.id,
            amount: night.folioAmount,
            description: `Reservation room ${night.reservationRoomId}, ${asDateOnly(night.stayDate)}`,
            createdBy: actorId,
          },
        });
        touchedFolio = true;
      }
    }
    for (const room of write.newRooms) {
      const createdRoom = await this.db.reservationRoom.create({
        data: {
          hotelId,
          reservationId: write.reservationId,
          roomTypeId: room.roomTypeId,
          adults: room.adults,
          children: room.children,
        },
      });
      for (let idx = 0; idx < room.nights.length; idx++) {
        const night = room.nights[idx]!;
        const createdNight = await this.db.reservationRoomNight.create({
          data: {
            reservationRoomId: createdRoom.id,
            stayDate: night.stayDate,
            nightlyRate: night.nightlyRate,
            activeSlot: 1,
          },
        });
        if (write.folioId !== null) {
          await this.db.folioItem.create({
            data: {
              hotelId,
              folioId: write.folioId,
              entryType: 'DEBIT',
              sourceType: 'ROOM_NIGHT',
              sourceId: createdNight.id,
              roomNightId: createdNight.id,
              amount: room.folioAmounts[idx]!,
              description: `Reservation room ${createdRoom.id}, ${asDateOnly(night.stayDate)}`,
              createdBy: actorId,
            },
          });
          touchedFolio = true;
        }
      }
    }
    await this.db.reservation.update({
      where: { id: write.reservationId, hotelId, status: 'CONFIRMED' },
      data: {
        checkInDate: write.checkInDate,
        checkOutDate: write.checkOutDate,
        bookingSource: write.bookingSource,
        notes: write.notes,
        totalAmount: write.totalAmount,
      },
    });
    let cancelledQrCount = 0;
    if (write.cancelPendingQr) {
      const cancelled = await this.db.paymentRequest.updateMany({
        where: { hotelId, reservationId: write.reservationId, status: 'PENDING' },
        data: { status: 'CANCELLED', cancelledReason: 'Đơn đặt phòng đã được chỉnh sửa' },
      });
      cancelledQrCount = cancelled.count;
    }
    await this.db.reservationAuditLog.create({
      data: {
        hotelId,
        reservationId: write.reservationId,
        actorId,
        action: 'AMENDED',
        reason: write.reason,
        changes: write.changes,
      },
    });
    if (touchedFolio && write.folioId !== null) {
      await this.db.billingAuditLog.create({
        data: {
          hotelId,
          actorId,
          action: 'RESERVATION_AMENDED',
          entityId: write.folioId,
          reason: write.reason,
        },
      });
    }
    return {
      reservation: (await this.findById(hotelId, write.reservationId))!,
      cancelledQrCount,
    };
  }
}
