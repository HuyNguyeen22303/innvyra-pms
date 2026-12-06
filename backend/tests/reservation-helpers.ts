import {
  Prisma,
  type BillingAuditLog,
  type BillingIdempotency,
  type Folio,
  type FolioItem,
  type MaintenanceBlock,
  type Payment,
  type PaymentRequest,
  type Room,
  type RoomOccupancy,
  type RoomType,
  type Stay,
} from '../src/generated/prisma/client.js';
import type { ReservationRepository } from '../src/modules/reservations/reservation.types.js';
import type { ReservationRecord } from '../src/modules/reservations/reservation.mapper.js';
import { asDateOnly } from '../src/modules/reservations/reservation.dates.js';
import { Money, roomCharge } from '../src/modules/billing/billing.money.js';

// Only an HTTP/unit test seam. No concurrency claims are made about this in-memory store.
export function memoryReservations(hotelId = 9007199254740995n) {
  let next = 9007199254741100n;
  const types = new Map<bigint, RoomType>();
  const capacities = new Map<bigint, number>();
  const records = new Map<bigint, ReservationRecord>();
  const guests = new Map<bigint, bigint>([[12n, hotelId]]);
  const physicalRooms = new Map<bigint, Room>();
  const stays = new Map<bigint, Stay & { occupancy: RoomOccupancy | null }>();
  const maintenanceBlocks = new Map<bigint, MaintenanceBlock>();
  const folios = new Map<bigint, Folio>();
  const folioItems = new Map<bigint, FolioItem>();
  const payments = new Map<bigint, Payment>();
  const paymentRequests = new Map<bigint, PaymentRequest>();
  const idempotency = new Map<string, BillingIdempotency>();
  const billingAudits: BillingAuditLog[] = [];
  const now = new Date();
  for (const id of [2n, 4n]) {
    types.set(id, {
      id,
      hotelId,
      code: `T${id}`,
      name: `Type ${id}`,
      description: null,
      maxAdults: 2,
      maxChildren: 1,
      basePrice: new Prisma.Decimal('900000.01'),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    capacities.set(id, 3);
  }

  const makeRoomNightFolioItem = (
    folioId: bigint,
    actorId: bigint,
    roomId: bigint,
    nightId: bigint,
    stayDate: Date,
    amount: Prisma.Decimal,
  ) => {
    const itemId = next++;
    folioItems.set(itemId, {
      id: itemId,
      hotelId,
      folioId,
      entryType: 'DEBIT',
      sourceType: 'ROOM_NIGHT',
      sourceId: nightId,
      roomNightId: nightId,
      serviceOrderItemId: null,
      amount,
      description: `Reservation room ${roomId}, ${asDateOnly(stayDate)}`,
      relatedItemId: null,
      createdBy: actorId,
      createdAt: new Date(),
    });
  };

  const openFolioFor = (reservationId: bigint, actorId = 1n): Folio => {
    const existing = [...folios.values()].find(
      (f) => f.hotelId === hotelId && f.reservationId === reservationId,
    );
    if (existing) return existing;
    const record = records.get(reservationId)!;
    const folioId = next++;
    const folio: Folio = {
      id: folioId,
      hotelId,
      reservationId,
      currency: 'VND',
      status: 'OPEN',
      openedAt: new Date(),
      closedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    folios.set(folioId, folio);
    for (const room of record.rooms) {
      if ((room as { supersededAt?: Date | null }).supersededAt) continue;
      for (const night of room.nights) {
        if ((night as { supersededAt?: Date | null }).supersededAt) continue;
        makeRoomNightFolioItem(
          folioId,
          actorId,
          room.id,
          night.id,
          night.stayDate,
          roomCharge(night.nightlyRate),
        );
      }
    }
    return folio;
  };

  const addDepositFor = (
    reservationId: bigint,
    amount: string,
    actorId = 1n,
  ): { folio: Folio; payment: Payment } => {
    const folio = openFolioFor(reservationId, actorId);
    const paymentId = next++;
    const payment: Payment = {
      id: paymentId,
      hotelId,
      folioId: folio.id,
      paymentType: 'DEPOSIT',
      paymentMethod: 'CASH',
      amount: new Prisma.Decimal(amount),
      status: 'CONFIRMED',
      referenceNumber: null,
      originalPaymentId: null,
      reason: null,
      processedBy: actorId,
      processedAt: new Date(),
      createdAt: new Date(),
    };
    payments.set(paymentId, payment);
    return { folio, payment };
  };

  const checkInRoom = (
    reservationId: bigint,
    reservationRoomId: bigint,
    roomNumber = '101',
    actorId = 1n,
  ) => {
    const record = records.get(reservationId)!;
    const room = record.rooms.find((r) => r.id === reservationRoomId)!;
    const physicalId = next++;
    physicalRooms.set(physicalId, {
      id: physicalId,
      hotelId,
      roomTypeId: room.roomTypeId,
      roomNumber,
      floorNumber: 1,
      physicalStatus: 'ACTIVE',
      maintenanceManaged: false,
      housekeepingStatus: 'READY',
      notes: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    const stayId = next++;
    const stay: Stay & { occupancy: RoomOccupancy | null } = {
      id: stayId,
      hotelId,
      roomTypeId: room.roomTypeId,
      reservationRoomId,
      currentRoomId: physicalId,
      status: 'CHECKED_IN',
      actualCheckinAt: new Date(),
      actualCheckoutAt: null,
      checkinStaffId: actorId,
      checkoutStaffId: null,
      checkinNotes: null,
      checkoutNotes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      occupancy: {
        roomId: physicalId,
        stayId,
        hotelId,
        roomTypeId: room.roomTypeId,
        occupiedAt: new Date(),
      },
    };
    stays.set(stayId, stay);
    room.roomId = physicalId;
    room.stay = {
      id: stayId,
      status: 'CHECKED_IN',
      actualCheckinAt: stay.actualCheckinAt,
      actualCheckoutAt: null,
    };
    record.status = record.rooms.every((r) => r.stay?.status === 'CHECKED_IN')
      ? 'CHECKED_IN'
      : 'PARTIALLY_CHECKED_IN';
    openFolioFor(reservationId, actorId);
    return { stayId, physicalRoomId: physicalId };
  };

  const billingAdapter = {
    key: async (hid: bigint, keyHash: string) =>
      idempotency.get(`${hid}:${keyHash}`) ?? null,
    saveKey: async (
      hid: bigint,
      keyHash: string,
      requestHash: string,
      response: Prisma.InputJsonValue,
    ) => {
      const entry: BillingIdempotency = {
        id: next++,
        hotelId: hid,
        keyHash,
        requestHash,
        response: response as Prisma.JsonValue,
        createdAt: new Date(),
      };
      idempotency.set(`${hid}:${keyHash}`, entry);
      return entry;
    },
    ledger: async (hid: bigint, folioId: bigint) => ({
      items: [...folioItems.values()]
        .filter((i) => i.hotelId === hid && i.folioId === folioId)
        .map((i) => ({ entryType: i.entryType, amount: i.amount })),
      payments: [...payments.values()]
        .filter((p) => p.hotelId === hid && p.folioId === folioId)
        .map((p) => ({ paymentType: p.paymentType, status: p.status, amount: p.amount })),
    }),
    pendingPayments: async (hid: bigint, folioId: bigint) =>
      [...payments.values()].filter(
        (p) => p.hotelId === hid && p.folioId === folioId && p.status === 'PENDING',
      ).length,
    openFolio: async () => {
      throw new Error('Use openFolioFor helper in unit tests');
    },
    reservationFolio: async (hid: bigint, reservationId: bigint) =>
      [...folios.values()].find((f) => f.hotelId === hid && f.reservationId === reservationId) ??
      null,
    createFolio: async (_hid: bigint, reservationId: bigint) => openFolioFor(reservationId),
    createItem: async (data: Prisma.FolioItemUncheckedCreateInput) => {
      const id = next++;
      const created: FolioItem = {
        id,
        hotelId: data.hotelId as bigint,
        folioId: data.folioId as bigint,
        entryType: data.entryType as FolioItem['entryType'],
        sourceType: data.sourceType as FolioItem['sourceType'],
        sourceId: (data.sourceId as bigint | null | undefined) ?? null,
        roomNightId: (data.roomNightId as bigint | null | undefined) ?? null,
        serviceOrderItemId: (data.serviceOrderItemId as bigint | null | undefined) ?? null,
        amount: new Prisma.Decimal(data.amount as string | number | Prisma.Decimal),
        description: data.description,
        relatedItemId: (data.relatedItemId as bigint | null | undefined) ?? null,
        createdBy: data.createdBy as bigint,
        createdAt: new Date(),
      };
      folioItems.set(id, created);
      return created;
    },
    createItems: async (data: Prisma.FolioItemCreateManyInput[]) => {
      for (const row of data) await billingAdapter.createItem(row);
      return { count: data.length };
    },
    audit: async (
      scope: { hotelId: bigint; actorId: bigint },
      action: string,
      entityId: bigint,
      reason: string | null = null,
    ) => {
      const entry: BillingAuditLog = {
        id: next++,
        hotelId: scope.hotelId,
        actorId: scope.actorId,
        action,
        entityId,
        reason,
        createdAt: new Date(),
      };
      billingAudits.push(entry);
      return entry;
    },
  };

  const isActiveRoom = (room: ReservationRecord['rooms'][number]) =>
    !(room as { supersededAt?: Date | null }).supersededAt;
  const isActiveNight = (night: ReservationRecord['rooms'][number]['nights'][number]) =>
    !(night as { supersededAt?: Date | null }).supersededAt;

  const repository: ReservationRepository = {
    transactionBilling: () =>
      billingAdapter as unknown as ReturnType<ReservationRepository['transactionBilling']>,
    withHotelLock: async (_id, action) => action(repository),
    snapshot: async (action) => action(repository),
    hotel: async (id) => (id === hotelId ? { timezone: 'Asia/Ho_Chi_Minh' } : null),
    guest: async (hid, id) => (guests.get(id) === hid ? { id } : null),
    roomTypes: async (hid, ids) =>
      [...types.values()].filter(
        (t) => t.hotelId === hid && (ids ? ids.includes(t.id) : t.isActive),
      ),
    capacity: async (hid, id) => (types.get(id)?.hotelId === hid ? (capacities.get(id) ?? 0) : 0),
    occupied: async (hid, typeId, from, until, excludeReservationId) => {
      const nights = new Map<string, number>();
      for (const record of records.values()) {
        if (
          record.hotelId !== hid ||
          (excludeReservationId && record.id === excludeReservationId) ||
          !['CONFIRMED', 'PARTIALLY_CHECKED_IN', 'CHECKED_IN', 'CHECKED_OUT'].includes(
            record.status,
          )
        )
          continue;
        for (const room of record.rooms.filter((r) => isActiveRoom(r) && r.roomTypeId === typeId))
          for (const night of room.nights.filter(
            (n) => isActiveNight(n) && n.stayDate >= from && n.stayDate < until,
          )) {
            const day = asDateOnly(night.stayDate);
            nights.set(day, (nights.get(day) ?? 0) + 1);
          }
      }
      return [...nights].map(([day, count]) => ({
        stayDate: new Date(`${day}T00:00:00Z`),
        _count: { _all: count },
      }));
    },
    availableByRoomType: async (hid, ids, from, until, excludeReservationId) => {
      const result = new Map<bigint, number>();
      for (const id of ids) {
        const capacity = await repository.capacity(hid, id);
        const nights = await repository.occupied(hid, id, from, until, excludeReservationId);
        result.set(id, Math.max(0, capacity - Math.max(0, ...nights.map((row) => row._count._all))));
      }
      return result;
    },
    findById: async (hid, id) => {
      const record = records.get(id);
      if (!record || record.hotelId !== hid) return null;
      const activeRooms = record.rooms
        .filter(isActiveRoom)
        .map((room) => ({ ...room, nights: room.nights.filter(isActiveNight) }));
      return {
        ...record,
        _count: { rooms: activeRooms.length },
        rooms: activeRooms,
      };
    },
    list: async (hid, query) => {
      const items = [...records.values()]
        .filter(
          (r) =>
            r.hotelId === hid &&
            (!query.status || r.status === query.status) &&
            (!query.search || r.confirmationCode.includes(query.search)),
        )
        .map((r) => ({ ...r, _count: { rooms: r.rooms.filter(isActiveRoom).length } }));
      return {
        items: items.slice((query.page - 1) * query.limit, query.page * query.limit),
        total: items.length,
      };
    },
    create: async (hid, actorId, input) => {
      const id = next++;
      const record: ReservationRecord = {
        id,
        hotelId: hid,
        confirmationCode: `INN-${id}`,
        bookerGuestId: input.guestId,
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        status: 'CONFIRMED',
        bookingSource: input.bookingSource,
        totalAmount: input.totalAmount,
        currency: 'VND',
        notes: input.notes,
        cancellationReason: null,
        cancelledAt: null,
        cancelledBy: null,
        createdBy: actorId,
        createdAt: now,
        updatedAt: now,
        bookerGuest: { id: input.guestId, fullName: 'Synthetic guest' },
        creator: { id: actorId, fullName: 'Staff' },
        canceller: null,
        audits: [],
        _count: { rooms: input.rooms.length },
        rooms: input.rooms.map((room) => {
          const roomId = next++;
          const type = types.get(room.roomTypeId)!;
          return {
            id: roomId,
            hotelId: hid,
            reservationId: id,
            roomTypeId: room.roomTypeId,
            roomId: null,
            stay: null,
            adults: room.adults,
            children: room.children,
            supersededAt: null,
            createdAt: now,
            updatedAt: now,
            roomType: { id: type.id, code: type.code, name: type.name },
            nights: room.nights.map((n) => ({
              ...n,
              id: next++,
              reservationRoomId: roomId,
              supersededAt: null,
              activeSlot: 1,
              createdAt: now,
            })),
          };
        }),
      };
      records.set(id, record);
      return record;
    },
    cancel: async (hid, id, actorId, reason) => {
      const record = records.get(id)!;
      if (record.hotelId !== hid) throw new Error('Unscoped cancel');
      const updated: ReservationRecord = {
        ...record,
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancelledBy: actorId,
        cancellationReason: reason,
        canceller: { id: actorId, fullName: 'Staff' },
      };
      records.set(id, updated);
      return updated;
    },
    noShow: async (hid, id, actorId, reason) => {
      const record = records.get(id)!;
      if (record.hotelId !== hid) throw new Error('Unscoped noShow');
      const updated: ReservationRecord = {
        ...record,
        status: 'NO_SHOW',
        cancelledAt: new Date(),
        cancelledBy: actorId,
        cancellationReason: reason,
        canceller: { id: actorId, fullName: 'Staff' },
      };
      records.set(id, updated);
      return updated;
    },
    findForExtend: async (hid, id) => {
      const record = records.get(id);
      if (!record || record.hotelId !== hid) return null;
      const folio =
        [...folios.values()].find((f) => f.hotelId === hid && f.reservationId === id) ?? null;
      return {
        ...record,
        folio: folio ? { id: folio.id, status: folio.status, currency: folio.currency } : null,
        rooms: record.rooms.filter(isActiveRoom).map((room) => {
          const stay = room.stay ? stays.get(room.stay.id) ?? null : null;
          const currentRoom = stay ? physicalRooms.get(stay.currentRoomId) ?? null : null;
          return {
            ...room,
            roomType: types.get(room.roomTypeId)!,
            nights: room.nights.filter(isActiveNight),
            stay: stay
              ? {
                  ...stay,
                  currentRoom: currentRoom
                    ? {
                        id: currentRoom.id,
                        roomNumber: currentRoom.roomNumber,
                        floorNumber: currentRoom.floorNumber,
                        isActive: currentRoom.isActive,
                        physicalStatus: currentRoom.physicalStatus,
                      }
                    : null,
                }
              : null,
          };
        }),
      } as unknown as Awaited<ReturnType<ReservationRepository['findForExtend']>>;
    },
    findForAmend: async (hid, id) => {
      const record = records.get(id);
      if (!record || record.hotelId !== hid) return null;
      const folio =
        [...folios.values()].find((f) => f.hotelId === hid && f.reservationId === id) ?? null;
      return {
        ...record,
        folio: folio ? { id: folio.id, status: folio.status, currency: folio.currency } : null,
        rooms: record.rooms.filter(isActiveRoom).map((room) => ({
          ...room,
          roomType: types.get(room.roomTypeId)!,
          stay: room.stay ? { id: room.stay.id, status: room.stay.status } : null,
          nights: room.nights.filter(isActiveNight).map((night) => {
            const item = [...folioItems.values()].find(
              (fi) => fi.hotelId === hid && fi.roomNightId === night.id,
            );
            return {
              ...night,
              folioItem: item ? { id: item.id, amount: item.amount } : null,
            };
          }),
        })),
      } as unknown as Awaited<ReturnType<ReservationRepository['findForAmend']>>;
    },
    pendingQrCount: async (hid, reservationId) =>
      [...paymentRequests.values()].filter(
        (pr) => pr.hotelId === hid && pr.reservationId === reservationId && pr.status === 'PENDING',
      ).length,
    roomMaintenanceConflict: async (hid, roomId, from, until, today) => {
      const found = [...maintenanceBlocks.values()].find(
        (b) =>
          b.hotelId === hid &&
          b.roomId === roomId &&
          (b.status === 'ACTIVE' ||
            (b.status === 'SCHEDULED' && b.startDate <= today) ||
            (b.status === 'SCHEDULED' && b.startDate < until && b.endDate > from)),
      );
      return found
        ? { id: found.id, startDate: found.startDate, endDate: found.endDate, status: found.status }
        : null;
    },
    roomAssignmentConflict: async (hid, roomId, excludeReservationRoomId, from, until) => {
      for (const record of records.values()) {
        if (
          record.hotelId !== hid ||
          !['CONFIRMED', 'PARTIALLY_CHECKED_IN', 'CHECKED_IN'].includes(record.status) ||
          !(record.checkInDate < until && record.checkOutDate > from)
        )
          continue;
        for (const room of record.rooms) {
          if (
            isActiveRoom(room) &&
            room.id !== excludeReservationRoomId &&
            room.roomId === roomId &&
            (!room.stay || room.stay.status === 'CHECKED_IN')
          ) {
            return {
              id: room.id,
              reservation: {
                confirmationCode: record.confirmationCode,
                checkInDate: record.checkInDate,
                checkOutDate: record.checkOutDate,
              },
            };
          }
        }
      }
      return null;
    },
    applyExtension: async (hid, actorId, write) => {
      const record = records.get(write.reservationId)!;
      record.checkOutDate = write.newCheckOutDate;
      record.totalAmount = write.newTotalAmount;
      for (const night of write.nights) {
        const room = record.rooms.find((r) => r.id === night.reservationRoomId)!;
        const nightId = next++;
        room.nights.push({
          id: nightId,
          reservationRoomId: night.reservationRoomId,
          stayDate: night.stayDate,
          nightlyRate: night.nightlyRate,
          supersededAt: null,
          activeSlot: 1,
          createdAt: new Date(),
        });
        makeRoomNightFolioItem(
          write.folioId,
          actorId,
          night.reservationRoomId,
          nightId,
          night.stayDate,
          night.folioAmount,
        );
      }
      record.audits.unshift({
        id: next++,
        hotelId: hid,
        reservationId: write.reservationId,
        actorId,
        action: 'EXTENDED',
        reason: write.reason,
        changes: write.changes as Prisma.JsonValue,
        createdAt: new Date(),
        actor: { id: actorId, fullName: 'Staff' },
      });
      billingAudits.push({
        id: next++,
        hotelId: hid,
        actorId,
        action: 'STAY_EXTENDED',
        entityId: write.folioId,
        reason: write.reason,
        createdAt: new Date(),
      });
      return (await repository.findById(hid, write.reservationId))!;
    },
    applyAmendment: async (hid, actorId, write) => {
      const record = records.get(write.reservationId)!;
      const supersededAt = new Date();
      const voidIds = new Set(write.supersededNights.map((n) => n.nightId));
      const voidRoomIds = new Set(write.supersededRoomIds);
      for (const room of record.rooms) {
        if (voidRoomIds.has(room.id)) room.supersededAt = supersededAt;
        for (const night of room.nights) {
          if (voidIds.has(night.id)) {
            night.supersededAt = supersededAt;
            night.activeSlot = null;
          }
        }
      }
      let touchedFolio = false;
      if (write.folioId !== null) {
        for (const item of write.supersededNights) {
          if (item.folioItemId !== null && item.creditAmount !== null && item.creditAmount.gt(0)) {
            await billingAdapter.createItem({
              hotelId: hid,
              folioId: write.folioId,
              entryType: 'CREDIT',
              sourceType: 'MANUAL_ADJUSTMENT',
              amount: new Money(item.creditAmount),
              description: item.description,
              relatedItemId: item.folioItemId,
              createdBy: actorId,
            });
            touchedFolio = true;
          }
        }
      }
      for (const update of write.keptRoomUpdates) {
        const room = record.rooms.find((r) => r.id === update.reservationRoomId)!;
        room.adults = update.adults;
        room.children = update.children;
      }
      for (const night of write.addedNightsToExistingRooms) {
        const room = record.rooms.find((r) => r.id === night.reservationRoomId)!;
        const nightId = next++;
        room.nights.push({
          id: nightId,
          reservationRoomId: night.reservationRoomId,
          stayDate: night.stayDate,
          nightlyRate: night.nightlyRate,
          supersededAt: null,
          activeSlot: 1,
          createdAt: new Date(),
        });
        if (write.folioId !== null) {
          makeRoomNightFolioItem(
            write.folioId,
            actorId,
            night.reservationRoomId,
            nightId,
            night.stayDate,
            night.folioAmount,
          );
          touchedFolio = true;
        }
      }
      for (const newRoom of write.newRooms) {
        const roomId = next++;
        const type = types.get(newRoom.roomTypeId)!;
        const createdNights: ReservationRecord['rooms'][number]['nights'] = [];
        for (let idx = 0; idx < newRoom.nights.length; idx++) {
          const n = newRoom.nights[idx]!;
          const nightId = next++;
          createdNights.push({
            id: nightId,
            reservationRoomId: roomId,
            stayDate: n.stayDate,
            nightlyRate: n.nightlyRate,
            supersededAt: null,
            activeSlot: 1,
            createdAt: new Date(),
          });
          if (write.folioId !== null) {
            makeRoomNightFolioItem(
              write.folioId,
              actorId,
              roomId,
              nightId,
              n.stayDate,
              newRoom.folioAmounts[idx]!,
            );
            touchedFolio = true;
          }
        }
        record.rooms.push({
          id: roomId,
          hotelId: hid,
          reservationId: write.reservationId,
          roomTypeId: newRoom.roomTypeId,
          roomId: null,
          stay: null,
          adults: newRoom.adults,
          children: newRoom.children,
          supersededAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          roomType: { id: type.id, code: type.code, name: type.name },
          nights: createdNights,
        });
      }
      record.checkInDate = write.checkInDate;
      record.checkOutDate = write.checkOutDate;
      record.bookingSource = write.bookingSource;
      record.notes = write.notes;
      record.totalAmount = write.totalAmount;
      let cancelledQrCount = 0;
      if (write.cancelPendingQr) {
        for (const pr of paymentRequests.values()) {
          if (pr.hotelId === hid && pr.reservationId === write.reservationId && pr.status === 'PENDING') {
            pr.status = 'CANCELLED';
            pr.cancelledReason = 'Đơn đặt phòng đã được chỉnh sửa';
            cancelledQrCount++;
          }
        }
      }
      record.audits.unshift({
        id: next++,
        hotelId: hid,
        reservationId: write.reservationId,
        actorId,
        action: 'AMENDED',
        reason: write.reason,
        changes: write.changes as Prisma.JsonValue,
        createdAt: new Date(),
        actor: { id: actorId, fullName: 'Staff' },
      });
      if (touchedFolio && write.folioId !== null) {
        billingAudits.push({
          id: next++,
          hotelId: hid,
          actorId,
          action: 'RESERVATION_AMENDED',
          entityId: write.folioId,
          reason: write.reason,
          createdAt: new Date(),
        });
      }
      return {
        reservation: (await repository.findById(hid, write.reservationId))!,
        cancelledQrCount,
      };
    },
  };
  return {
    repository,
    types,
    capacities,
    records,
    guests,
    physicalRooms,
    stays,
    maintenanceBlocks,
    folios,
    folioItems,
    payments,
    paymentRequests,
    billingAudits,
    openFolioFor,
    addDepositFor,
    checkInRoom,
    nextId: () => next++,
  };
}

// Future relative dates keep normal test runs independent of the calendar year.
export function futureDay(offset: number) {
  return new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
}
export const reservationInput = () => ({
  guestId: '12',
  checkInDate: futureDay(10),
  checkOutDate: futureDay(12),
  rooms: [{ roomTypeId: '2', quantity: 1, adults: 2, children: 0 }],
  bookingSource: 'DIRECT' as const,
});
