import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { asDate, asDateOnly, hotelToday } from '../src/modules/reservations/reservation.dates.js';
import { hashPassword } from '../src/shared/utils/password.js';
import { ROLE_CODES } from '../src/shared/types/roles.js';
import { memoryGuests } from './guest-helpers.js';
import { memoryRooms } from './room-helpers.js';
import { MemoryAuthRepository, testEnv, testPassword } from './helpers.js';
import { futureDay, memoryReservations, reservationInput } from './reservation-helpers.js';

describe('reservations HTTP: auth, roles, dates, availability and lifecycle', () => {
  let hash: string;
  let auth: MemoryAuthRepository;
  let store: ReturnType<typeof memoryReservations>;
  let app: ReturnType<typeof createApp>;
  let token: string;
  beforeAll(async () => {
    hash = await hashPassword(testPassword);
  });
  beforeEach(async () => {
    auth = new MemoryAuthRepository(hash);
    store = memoryReservations();
    app = createApp(
      testEnv,
      auth,
      memoryRooms().repositories,
      memoryGuests().repository,
      store.repository,
    );
    token = (
      await new AuthService(auth, testEnv).login({ username: 'admin', password: testPassword })
    ).data.accessToken;
  });
  const post = (body: object = reservationInput()) =>
    request(app)
      .post('/api/v1/reservations')
      .auth(token, { type: 'bearer' })
      .set('X-CSRF-Protection', '1')
      .send(body);
  const get = (path = '/reservations') =>
    request(app).get(`/api/v1${path}`).auth(token, { type: 'bearer' });
  const cancel = (id: string, reason = 'Travel plans changed') =>
    request(app)
      .post(`/api/v1/reservations/${id}/cancel`)
      .auth(token, { type: 'bearer' })
      .set('X-CSRF-Protection', '1')
      .send({ reason });
  const noShow = (id: string, reason = 'Guest did not arrive') =>
    request(app)
      .post(`/api/v1/reservations/${id}/no-show`)
      .auth(token, { type: 'bearer' })
      .set('X-CSRF-Protection', '1')
      .send({ reason });
  const hotelNowDay = () => hotelToday('Asia/Ho_Chi_Minh');
  const addDays = (dateStr: string, days: number) =>
    asDateOnly(new Date(asDate(dateStr).getTime() + days * 86400000));
  const todayReservationInput = (nights = 2) => {
    const checkInDate = hotelNowDay();
    return {
      ...reservationInput(),
      checkInDate,
      checkOutDate: addDays(checkInDate, nights),
    };
  };
  const available = (extra: object = {}) =>
    get('/rooms/availability').query({
      checkInDate: futureDay(10),
      checkOutDate: futureDay(12),
      adults: '2',
      children: '0',
      ...extra,
    });
  it('requires JWT and a live server-side session', async () => {
    expect((await request(app).get('/api/v1/rooms/availability')).status).toBe(401);
    expect((await request(app).post('/api/v1/reservations').send(reservationInput())).status).toBe(
      401,
    );
    for (const session of auth.sessions.values()) session.revokedAt = new Date();
    expect((await get()).status).toBe(401);
  });
  it.each(ROLE_CODES)(
    'enforces %s permissions for read, create, availability and cancel',
    async (role) => {
      const created = await post();
      auth.users.get('admin')!.role.code = role;
      const write = ['ADMIN', 'MANAGER', 'RECEPTIONIST'].includes(role);
      const read = write || role === 'ACCOUNTANT';
      expect((await get()).status).toBe(read ? 200 : 403);
      expect((await get(`/reservations/${created.body.data.id}`)).status).toBe(read ? 200 : 403);
      expect((await available()).status).toBe(write ? 200 : 403);
      expect((await post()).status).toBe(write ? 201 : 403);
      expect((await cancel(created.body.data.id)).status).toBe(write ? 200 : 403);
      if (write) {
        const freshForNoShow = await post(todayReservationInput());
        expect((await noShow(freshForNoShow.body.data.id)).status).toBe(200);
      }
    },
  );
  it('requires CSRF and rejects arbitrary PATCH, assignment and status/price writes', async () => {
    expect(
      (
        await request(app)
          .post('/api/v1/reservations')
          .auth(token, { type: 'bearer' })
          .send(reservationInput())
      ).status,
    ).toBe(403);
    for (const field of ['hotelId', 'status', 'totalAmount', 'createdBy', 'roomId'])
      expect((await post({ ...reservationInput(), [field]: '1' })).status).toBe(422);
    expect(
      (
        await request(app)
          .patch('/api/v1/reservations/1')
          .auth(token, { type: 'bearer' })
          .send({ status: 'CONFIRMED' })
      ).status,
    ).toBe(404);
  });
  it('creates multiple rooms/types with safe BigInt, exact snapshots and private guest projection', async () => {
    const result = await post({
      ...reservationInput(),
      rooms: [
        { roomTypeId: '2', quantity: 2, adults: 2, children: 1 },
        { roomTypeId: '4', quantity: 1, adults: 1, children: 0 },
      ],
    });
    expect(result.status).toBe(201);
    expect(result.body.data).toMatchObject({
      status: 'CONFIRMED',
      totalRooms: 3,
      totalNights: 2,
      totalAmount: '5400000.06',
      currency: 'VND',
    });
    expect(typeof result.body.data.id).toBe('string');
    expect(result.body.data.rooms).toHaveLength(3);
    for (const room of result.body.data.rooms) {
      expect(room.roomId).toBeNull();
      expect(room.nights).toHaveLength(2);
    }
    expect(Object.keys(result.body.data.bookerGuest)).toEqual(['id', 'fullName']);
    expect(result.text).not.toMatch(/document|ciphertext|password|phone|email/);
    const listed = await get();
    expect(listed.body.data.pagination).toMatchObject({ total: 1, page: 1, totalPages: 1 });
    expect(listed.body.data.items[0]).not.toHaveProperty('rooms');
    expect((await get(`/reservations/${result.body.data.id}`)).headers['cache-control']).toBe(
      'no-store',
    );
  });
  it('availability uses the busiest night and half-open boundaries', async () => {
    expect((await available({ roomTypeId: '2' })).body.data[0].availableRooms).toBe(3);
    const booking = {
      ...reservationInput(),
      checkInDate: futureDay(11),
      checkOutDate: futureDay(13),
      rooms: [{ roomTypeId: '2', quantity: 3, adults: 2, children: 0 }],
    };
    expect((await post(booking)).status).toBe(201);
    expect((await available({ roomTypeId: '2' })).body.data[0].availableRooms).toBe(0);
    expect((await post()).status).toBe(409);
    expect(
      (
        await available({
          roomTypeId: '2',
          checkInDate: futureDay(13),
          checkOutDate: futureDay(14),
        })
      ).body.data[0].availableRooms,
    ).toBe(3);
    expect(
      (await available({ roomTypeId: '2', checkInDate: futureDay(9), checkOutDate: futureDay(11) }))
        .body.data[0].availableRooms,
    ).toBe(3);
  });
  it('rejects equal, reversed, past, excessive and malformed dates', async () => {
    for (const dates of [
      { checkOutDate: futureDay(10) },
      { checkOutDate: futureDay(9) },
      { checkInDate: futureDay(-1) },
      { checkOutDate: futureDay(50) },
      { checkInDate: '2026-02-30' },
    ]) {
      expect((await available(dates)).status).toBe(422);
      expect((await post({ ...reservationInput(), ...dates })).status).toBe(422);
    }
  });
  it('rejects missing/deleted/foreign guests and foreign room types without leaking data', async () => {
    store.guests.set(13n, 2n);
    for (const guestId of ['99', '13'])
      expect((await post({ ...reservationInput(), guestId })).body.error.code).toBe(
        'GUEST_NOT_FOUND',
      );
    store.guests.delete(12n);
    expect((await post()).status).toBe(404);
    store.guests.set(12n, 9007199254740995n);
    store.types.get(2n)!.hotelId = 2n;
    expect((await post()).body.error.code).toBe('ROOM_TYPE_NOT_FOUND');
    expect((await available({ roomTypeId: '2' })).status).toBe(404);
    expect((await available()).body.data.map((t: { roomTypeId: string }) => t.roomTypeId)).toEqual([
      '4',
    ]);
  });
  it('handles inactive/missing types, guest capacity and quantity validation', async () => {
    expect((await available({ roomTypeId: '999' })).status).toBe(404);
    store.types.get(2n)!.isActive = false;
    expect((await available({ roomTypeId: '2' })).status).toBe(409);
    expect((await post()).body.error.code).toBe('ROOM_TYPE_INACTIVE');
    store.types.get(2n)!.isActive = true;
    expect((await available({ adults: '3' })).body.data).toEqual([]);
    expect(
      (await post({ ...reservationInput(), rooms: [{ roomTypeId: '2', quantity: 1, adults: 3 }] }))
        .body.error.code,
    ).toBe('ROOM_CAPACITY_EXCEEDED');
    for (const quantity of [0, -1, 0.5])
      expect(
        (await post({ ...reservationInput(), rooms: [{ roomTypeId: '2', quantity, adults: 2 }] }))
          .status,
      ).toBe(422);
  });
  it('cancels idempotently, preserves audit/snapshots and releases capacity exactly once', async () => {
    const created = await post();
    const id = created.body.data.id;
    expect((await available({ roomTypeId: '2' })).body.data[0].availableRooms).toBe(2);
    expect((await cancel(id)).status).toBe(200);
    const first = (await get(`/reservations/${id}`)).body.data;
    expect((await cancel(id, 'Different second reason')).status).toBe(200);
    const second = (await get(`/reservations/${id}`)).body.data;
    expect(second.cancellation).toEqual(first.cancellation);
    expect(second.totalAmount).toEqual(created.body.data.totalAmount);
    expect(second.rooms).toEqual(created.body.data.rooms);
    expect((await available({ roomTypeId: '2' })).body.data[0].availableRooms).toBe(3);
  });
  it.each(['CHECKED_IN', 'CHECKED_OUT', 'NO_SHOW'] as const)(
    'rejects cancelling %s',
    async (status) => {
      const created = await post();
      store.records.get(BigInt(created.body.data.id))!.status = status;
      expect((await cancel(created.body.data.id)).body.error.code).toBe(
        'RESERVATION_CANNOT_BE_CANCELLED',
      );
    },
  );
  it('marks no-show successfully on/after arrival date, rejects future arrival dates, and preserves audit', async () => {
    const futureBooking = await post();
    expect((await noShow(futureBooking.body.data.id)).status).toBe(409);
    expect((await noShow(futureBooking.body.data.id)).body.error.code).toBe('INVALID_NO_SHOW_DATE');

    const created = await post(todayReservationInput());
    const id = created.body.data.id;
    expect((await available({ roomTypeId: '2', checkInDate: hotelNowDay(), checkOutDate: addDays(hotelNowDay(), 2) })).body.data[0].availableRooms).toBe(2);
    const res = await noShow(id, 'Guest never arrived');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('NO_SHOW');
    const detail = (await get(`/reservations/${id}`)).body.data;
    expect(detail.status).toBe('NO_SHOW');
    expect(detail.cancellation).toBeTruthy();
    expect(detail.cancellation.reason).toBe('Guest never arrived');
    expect(detail.totalAmount).toEqual(created.body.data.totalAmount);
    expect(detail.rooms).toEqual(created.body.data.rooms);
    // Rooms released — same as cancel
    expect((await available({ roomTypeId: '2', checkInDate: hotelNowDay(), checkOutDate: addDays(hotelNowDay(), 2) })).body.data[0].availableRooms).toBe(3);

    // Past check-in booking can still be marked no-show
    const pastBooking = await post(todayReservationInput());
    store.records.get(BigInt(pastBooking.body.data.id))!.checkInDate = asDate(addDays(hotelNowDay(), -2));
    expect((await noShow(pastBooking.body.data.id)).status).toBe(200);
  });
  it('no-show is idempotent', async () => {
    const created = await post(todayReservationInput());
    const id = created.body.data.id;
    expect((await noShow(id)).status).toBe(200);
    const first = (await get(`/reservations/${id}`)).body.data;
    expect((await noShow(id, 'Different second reason')).status).toBe(200);
    const second = (await get(`/reservations/${id}`)).body.data;
    expect(second.cancellation).toEqual(first.cancellation);
    expect(second.status).toBe('NO_SHOW');
    // Rooms released exactly once
    expect((await available({ roomTypeId: '2', checkInDate: hotelNowDay(), checkOutDate: addDays(hotelNowDay(), 2) })).body.data[0].availableRooms).toBe(3);
  });
  it.each(['CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'PARTIALLY_CHECKED_IN'] as const)(
    'rejects no-show for %s',
    async (status) => {
      const created = await post();
      store.records.get(BigInt(created.body.data.id))!.status = status;
      expect((await noShow(created.body.data.id)).body.error.code).toBe(
        'RESERVATION_CANNOT_BE_NO_SHOW',
      );
    },
  );
  it('no-show requires auth and CSRF', async () => {
    const created = await post();
    const id = created.body.data.id;
    expect(
      (await request(app).post(`/api/v1/reservations/${id}/no-show`).send({ reason: 'x' })).status,
    ).toBe(401);
    expect(
      (
        await request(app)
          .post(`/api/v1/reservations/${id}/no-show`)
          .auth(token, { type: 'bearer' })
          .send({ reason: 'x' })
      ).status,
    ).toBe(403);
  });
  it('no-show rejects invalid id and not found', async () => {
    expect(
      (
        await request(app)
          .post('/api/v1/reservations/abc/no-show')
          .auth(token, { type: 'bearer' })
          .set('X-CSRF-Protection', '1')
          .send({ reason: 'x' })
      ).status,
    ).toBe(422);
    expect((await noShow('9999')).status).toBe(404);
  });
  it('cancel still works after no-show change', async () => {
    const created1 = await post(todayReservationInput());
    const created2 = await post(todayReservationInput());
    // Cancel one, no-show the other
    expect((await cancel(created1.body.data.id)).status).toBe(200);
    expect((await noShow(created2.body.data.id)).status).toBe(200);
    // Verify both released correctly
    expect((await available({ roomTypeId: '2', checkInDate: hotelNowDay(), checkOutDate: addDays(hotelNowDay(), 2) })).body.data[0].availableRooms).toBe(3);
  });
  it('hides foreign reservations, notes and restricted guest search', async () => {
    const created = await post({ ...reservationInput(), notes: 'Private preference' });
    auth.users.get('admin')!.role.code = 'ACCOUNTANT';
    const detail = await get(`/reservations/${created.body.data.id}`);
    expect(detail.body.data).not.toHaveProperty('notes');
    expect((await get().query({ guestSearch: 'Guest' })).status).toBe(403);
    auth.users.get('admin')!.role.code = 'ADMIN';
    store.records.get(BigInt(created.body.data.id))!.hotelId = 999n;
    expect((await get(`/reservations/${created.body.data.id}`)).status).toBe(404);
    expect((await cancel(created.body.data.id)).status).toBe(404);
    expect((await noShow(created.body.data.id)).status).toBe(404);
    expect((await get()).body.data.items).toEqual([]);
  });
  it('serves Swagger UI/JSON with the required reservation contracts', async () => {
    expect((await request(app).get('/api-docs/')).status).toBe(200);
    const spec = (await request(app).get('/api-docs/openapi.json')).body;
    const required = {
      '/rooms/availability': ['get'],
      '/reservations': ['get', 'post'],
      '/reservations/{id}': ['get'],
      '/reservations/{id}/cancel': ['post'],
      '/reservations/{id}/no-show': ['post'],
      '/reservations/{id}/extend-preview': ['get'],
      '/reservations/{id}/extend': ['post'],
      '/reservations/{id}/amend-preview': ['post'],
      '/reservations/{id}/amend': ['post'],
    };
    for (const [path, methods] of Object.entries(required)) {
      for (const method of methods) expect(spec.paths[path]).toHaveProperty(method);
      for (const op of Object.values(spec.paths[path]) as {
        security: unknown;
        description: string;
        responses: object;
      }[]) {
        expect(op.security).toEqual([{ bearerAuth: [] }]);
        expect(op.description).toContain('Roles:');
        expect(op.responses).toHaveProperty('409');
      }
    }
  });
  it('supports stay extension (M1/G1) including overstay catch-up, conflict guards, and idempotency', async () => {
    const created = await post(todayReservationInput(2));
    const id = created.body.data.id as string;
    const roomRec = created.body.data.rooms[0];
    const { physicalRoomId } = store.checkInRoom(BigInt(id), BigInt(roomRec.id), '201');
    const oldOut = addDays(hotelNowDay(), 2);
    const newOut = addDays(hotelNowDay(), 4);

    // Raise basePrice after booking (G1: old nights stay 900000.01, new nights use 1200000.00)
    store.types.get(2n)!.basePrice = new Prisma.Decimal('1200000.00');

    const previewRes = await get(`/reservations/${id}/extend-preview?newCheckOutDate=${newOut}`);
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data).toMatchObject({
      eligible: true,
      addedNights: 2,
      oldTotalAmount: '1800000.02',
      addedAmount: '2400000.00',
      newTotalAmount: '4200000.02',
    });

    // Missing Idempotency-Key rejected
    const missingKey = await request(app)
      .post(`/api/v1/reservations/${id}/extend`)
      .auth(token, { type: 'bearer' })
      .set('X-CSRF-Protection', '1')
      .send({ newCheckOutDate: newOut, reason: 'Extend 2 nights' });
    expect(missingKey.status).toBe(422);
    expect(missingKey.body.error.code).toBe('INVALID_IDEMPOTENCY_KEY');

    const extendKey = 'extend-key-0001';
    const extRes = await request(app)
      .post(`/api/v1/reservations/${id}/extend`)
      .auth(token, { type: 'bearer' })
      .set('X-CSRF-Protection', '1')
      .set('Idempotency-Key', extendKey)
      .send({ newCheckOutDate: newOut, reason: 'Extend 2 nights' });
    expect(extRes.status).toBe(200);
    expect(extRes.body.data).toMatchObject({
      checkOutDate: newOut,
      totalNights: 4,
      totalAmount: '4200000.02',
      addedNights: 2,
      addedAmount: '2400000.00',
    });
    expect(extRes.body.data.auditLogs[0]).toMatchObject({
      action: 'EXTENDED',
      reason: 'Extend 2 nights',
    });
    expect(extRes.body.data.rooms[0].nights.map((n: { nightlyRate: string }) => n.nightlyRate)).toEqual([
      '900000.01',
      '900000.01',
      '1200000.00',
      '1200000.00',
    ]);

    // Replay same key & payload succeeds idempotently; changed payload conflicts
    const replay = await request(app)
      .post(`/api/v1/reservations/${id}/extend`)
      .auth(token, { type: 'bearer' })
      .set('X-CSRF-Protection', '1')
      .set('Idempotency-Key', extendKey)
      .send({ newCheckOutDate: newOut, reason: 'Extend 2 nights' });
    expect(replay.status).toBe(200);
    expect(replay.body.data.totalAmount).toBe('4200000.02');

    const conflict = await request(app)
      .post(`/api/v1/reservations/${id}/extend`)
      .auth(token, { type: 'bearer' })
      .set('X-CSRF-Protection', '1')
      .set('Idempotency-Key', extendKey)
      .send({ newCheckOutDate: addDays(newOut, 1), reason: 'Extend 2 nights' });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('IDEMPOTENCY_CONFLICT');

    // Overstay catch-up + maintenance block conflict check
    const overstay = await post(todayReservationInput(1));
    const overId = overstay.body.data.id as string;
    const overRoom = store.checkInRoom(BigInt(overId), BigInt(overstay.body.data.rooms[0].id), '202');
    const rec = store.records.get(BigInt(overId))!;
    rec.checkInDate = asDate(addDays(hotelNowDay(), -2));
    rec.checkOutDate = asDate(hotelNowDay());
    rec.rooms[0]!.nights = [
      {
        id: store.nextId(),
        reservationRoomId: rec.rooms[0]!.id,
        stayDate: asDate(addDays(hotelNowDay(), -2)),
        nightlyRate: new Prisma.Decimal('900000.01'),
        supersededAt: null,
        activeSlot: 1,
        createdAt: new Date(),
      },
      {
        id: store.nextId(),
        reservationRoomId: rec.rooms[0]!.id,
        stayDate: asDate(addDays(hotelNowDay(), -1)),
        nightlyRate: new Prisma.Decimal('900000.01'),
        supersededAt: null,
        activeSlot: 1,
        createdAt: new Date(),
      },
    ];
    rec.totalAmount = new Prisma.Decimal('1800000.02');
    // Today -> tomorrow is allowed for overstay
    const overPreview = await get(`/reservations/${overId}/extend-preview?newCheckOutDate=${addDays(hotelNowDay(), 1)}`);
    expect(overPreview.body.data.eligible).toBe(true);
    // Scheduled maintenance block on physical room blocks extension
    store.maintenanceBlocks.set(store.nextId(), {
      id: store.nextId(),
      hotelId: 9007199254740995n,
      roomId: overRoom.physicalRoomId,
      maintenanceTicketId: null,
      startDate: asDate(hotelNowDay()),
      endDate: asDate(addDays(hotelNowDay(), 2)),
      status: 'SCHEDULED',
      reason: 'AC check',
      createdBy: 1n,
      releasedBy: null,
      releasedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const blockedPreview = await get(`/reservations/${overId}/extend-preview?newCheckOutDate=${addDays(hotelNowDay(), 1)}`);
    expect(blockedPreview.body.data.eligible).toBe(false);
    expect(blockedPreview.body.data.blockingCode).toBe('ROOM_UNDER_MAINTENANCE');

    // Multi-room partial checkout rejected (M1)
    const multi = await post({
      ...todayReservationInput(2),
      rooms: [{ roomTypeId: '2', quantity: 2, adults: 2, children: 0 }],
    });
    const multiId = multi.body.data.id as string;
    store.checkInRoom(BigInt(multiId), BigInt(multi.body.data.rooms[0].id), '203');
    expect(
      (await get(`/reservations/${multiId}/extend-preview?newCheckOutDate=${oldOut}`)).body.data
        .blockingCode,
    ).toBe('EXTENSION_NOT_ALLOWED');
    expect(physicalRoomId).toBeTruthy();
  });
  it('supports reservation amendment (S1/G1) with excludeReservationId, folio reconciliation, manager guard, and QR cancel', async () => {
    // Fill remaining 2 of 3 capacity on Type 2 for [futureDay(10), futureDay(12))
    await post({
      ...reservationInput(),
      rooms: [{ roomTypeId: '2', quantity: 2, adults: 2, children: 0 }],
    });
    const target = await post();
    const id = target.body.data.id as string;
    // Type 2 now has 0 remaining capacity on futureDay(10..12)
    expect((await available({ roomTypeId: '2' })).body.data[0].availableRooms).toBe(0);

    // Open folio & add full deposit 1,800,000.00 so reducing nights triggers overpayment guard
    const { folio } = store.addDepositFor(BigInt(id), '1800000.00');
    // Add a pending QR request
    const qrId = store.nextId();
    store.paymentRequests.set(qrId, {
      id: qrId,
      hotelId: 9007199254740995n,
      reservationId: BigInt(id),
      folioId: folio.id,
      paymentId: null,
      paymentType: 'PAYMENT',
      amount: new Prisma.Decimal('2.00'),
      memo: 'INN1234567890ABCDEF',
      status: 'PENDING',
      bankVersion: 1,
      bankBin: '970415',
      bankName: 'VietinBank',
      accountNumber: '123456',
      accountName: 'TEST',
      createdBy: 1n,
      confirmedBy: null,
      confirmedAt: null,
      cancelledReason: null,
      createdAt: new Date(),
    });

    // Raise basePrice after booking (G1 preserves 900000.01 on overlapping night futureDay(11))
    store.types.get(2n)!.basePrice = new Prisma.Decimal('1500000.00');

    // Shift [10, 12) -> [11, 13) overlaps night 11 where remaining capacity is 0!
    const shiftPayload = {
      checkInDate: futureDay(11),
      checkOutDate: futureDay(13),
      rooms: [{ roomTypeId: '2', quantity: 1, adults: 2, children: 0 }],
      bookingSource: 'PHONE',
      notes: 'Shifted +1 day',
      reason: 'Customer flight changed',
    };
    const previewShift = await request(app)
      .post(`/api/v1/reservations/${id}/amend-preview`)
      .auth(token, { type: 'bearer' })
      .set('X-CSRF-Protection', '1')
      .send({
        checkInDate: shiftPayload.checkInDate,
        checkOutDate: shiftPayload.checkOutDate,
        rooms: shiftPayload.rooms,
        bookingSource: shiftPayload.bookingSource,
        notes: shiftPayload.notes,
      });
    expect(previewShift.status).toBe(200);
    expect(previewShift.body.data).toMatchObject({
      eligible: true,
      pendingQrWillCancel: 1,
      after: { totalAmount: '2400000.01' }, // 900000.01 (kept) + 1500000.00 (new)
    });

    // Now test shortening to 1 night [11, 12) -> netCharges 900,000 < deposit 1,800,000 -> requires MANAGER/ADMIN
    const shortenPayload = {
      checkInDate: futureDay(11),
      checkOutDate: futureDay(12),
      rooms: [{ roomTypeId: '2', quantity: 1, adults: 2, children: 0 }],
      bookingSource: 'PHONE',
      notes: 'Only 1 night',
      reason: 'Shortened stay',
    };
    auth.users.get('admin')!.role.code = 'RECEPTIONIST';
    const recepPreview = await request(app)
      .post(`/api/v1/reservations/${id}/amend-preview`)
      .auth(token, { type: 'bearer' })
      .set('X-CSRF-Protection', '1')
      .send({
        checkInDate: shortenPayload.checkInDate,
        checkOutDate: shortenPayload.checkOutDate,
        rooms: shortenPayload.rooms,
        bookingSource: shortenPayload.bookingSource,
        notes: shortenPayload.notes,
      });
    expect(recepPreview.body.data.eligible).toBe(false);
    expect(recepPreview.body.data.blockingCode).toBe('AMENDMENT_REQUIRES_MANAGER');

    const recepAmend = await request(app)
      .post(`/api/v1/reservations/${id}/amend`)
      .auth(token, { type: 'bearer' })
      .set('X-CSRF-Protection', '1')
      .set('Idempotency-Key', 'amend-key-recep-01')
      .send(shortenPayload);
    expect(recepAmend.status).toBe(403);
    expect(recepAmend.body.error.code).toBe('AMENDMENT_REQUIRES_MANAGER');

    // MANAGER executes the same amendment -> succeeds, voids night 10, credits 900,000 on folio, cancels pending QR
    auth.users.get('admin')!.role.code = 'MANAGER';
    const mgrAmend = await request(app)
      .post(`/api/v1/reservations/${id}/amend`)
      .auth(token, { type: 'bearer' })
      .set('X-CSRF-Protection', '1')
      .set('Idempotency-Key', 'amend-key-mgr-001')
      .send(shortenPayload);
    expect(mgrAmend.status).toBe(200);
    expect(mgrAmend.body.data).toMatchObject({
      checkInDate: futureDay(11),
      checkOutDate: futureDay(12),
      totalNights: 1,
      totalAmount: '900000.01',
      cancelledQrCount: 1,
    });
    expect(store.paymentRequests.get(qrId)!.status).toBe('CANCELLED');
    expect(
      [...store.folioItems.values()].filter((i) => i.folioId === folio.id && i.entryType === 'CREDIT'),
    ).toHaveLength(1);
    // Night futureDay(10) was released back to capacity 1!
    expect(
      (await available({ roomTypeId: '2', checkInDate: futureDay(10), checkOutDate: futureDay(11) }))
        .body.data[0].availableRooms,
    ).toBe(1);

    // ACCOUNTANT reading detail sees auditLogs without private reason
    auth.users.get('admin')!.role.code = 'ACCOUNTANT';
    const accDetail = await get(`/reservations/${id}`);
    expect(accDetail.body.data.auditLogs).toHaveLength(1);
    expect(accDetail.body.data.auditLogs[0]).not.toHaveProperty('reason');
  });
});
