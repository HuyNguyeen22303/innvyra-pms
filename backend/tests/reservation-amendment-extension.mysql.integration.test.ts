import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createPrisma } from '../src/database/prisma.js';
import { PrismaAuthRepository } from '../src/modules/auth/auth.repository.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { PrismaBillingRepository } from '../src/modules/billing/billing.repository.js';
import { BillingService } from '../src/modules/billing/billing.service.js';
import { PrismaGuestRepository } from '../src/modules/guests/guest.repository.js';
import { PrismaHousekeepingRepository } from '../src/modules/housekeeping/housekeeping.repository.js';
import { PrismaMaintenanceRepository } from '../src/modules/maintenance/maintenance.repository.js';
import { MaintenanceBlockService } from '../src/modules/maintenance/maintenance-block.service.js';
import { PrismaPaymentQrRepository } from '../src/modules/payment-qr/payment-qr.repository.js';
import { PrismaReportRepository } from '../src/modules/reports/report.repository.js';
import { ReportService } from '../src/modules/reports/report.service.js';
import { PrismaReservationRepository } from '../src/modules/reservations/reservation.repository.js';
import { ReservationService } from '../src/modules/reservations/reservation.service.js';
import { asDate, asDateOnly, hotelToday } from '../src/modules/reservations/reservation.dates.js';
import { createReservationBody } from '../src/modules/reservations/reservation.schema.js';
import type { ReservationScope } from '../src/modules/reservations/reservation.types.js';
import { PrismaRoomRepository } from '../src/modules/rooms/room.repository.js';
import { PrismaRoomTypeRepository } from '../src/modules/room-types/room-type.repository.js';
import { RoomTypeService } from '../src/modules/room-types/room-type.service.js';
import { PrismaStayRepository } from '../src/modules/stays/stay.repository.js';
import { StayService } from '../src/modules/stays/stay.service.js';
import type { RoleCode } from '../src/shared/types/roles.js';
import { hashPassword } from '../src/shared/utils/password.js';
import { testEnv, testPassword } from './helpers.js';

const testUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testUrl)(
  'Reservation Amendment, Stay Extension & No-Show Date Guard (MySQL)',
  () => {
    let db: ReturnType<typeof createPrisma>;
    let second: ReturnType<typeof createPrisma>;
    let bookings: ReservationService;
    let stays: StayService;
    let billing: BillingService;
    let blocks: MaintenanceBlockService;
    let reports: ReportService;
    let roomTypes: RoomTypeService;
    let scope: ReservationScope;
    let guestId: bigint;
    let typeId: bigint;
    let roomIds: bigint[] = [];
    let hotels: bigint[] = [];
    let app: ReturnType<typeof createApp>;
    let otherApp: ReturnType<typeof createApp>;
    let token: string;
    let passwordHash: string;
    let today: string;

    const addDays = (base: string, days: number) =>
      asDateOnly(new Date(asDate(base).getTime() + days * 86_400_000));

    const changeRole = async (code: RoleCode) => {
      const role = await db.role.upsert({
        where: { code },
        create: { code, name: code },
        update: {},
      });
      await db.staffUser.update({ where: { id: scope.actorId }, data: { roleId: role.id } });
    };

    const post = (path: string, body: object = {}, key?: string, target = app) => {
      const req = request(target)
        .post(`/api/v1${path}`)
        .auth(token, { type: 'bearer' })
        .set('X-CSRF-Protection', '1');
      if (key) req.set('Idempotency-Key', key);
      return req.send(body);
    };

    const get = (path: string, target = app) =>
      request(target).get(`/api/v1${path}`).auth(token, { type: 'bearer' });

    beforeAll(async () => {
      const url = new URL(testUrl!);
      if (
        process.env.NODE_ENV !== 'test' ||
        !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
        !/^\/[A-Za-z0-9_]+_test$/.test(url.pathname) ||
        (process.env.DATABASE_URL && new URL(process.env.DATABASE_URL).pathname === url.pathname)
      )
        throw new Error(
          'Amendment/extension MySQL tests require a separate local TEST_DATABASE_URL ending _test and NODE_ENV=test',
        );
      db = createPrisma(testUrl!);
      second = createPrisma(testUrl!);
      await db.$connect();
      await second.$connect();
      passwordHash = await hashPassword(testPassword);
    });

    beforeEach(async () => {
      hotels = [];
      roomIds = [];
      today = hotelToday('Asia/Ho_Chi_Minh');
      const prefix = `amend_${randomUUID().replaceAll('-', '')}`;
      const hotel = await db.hotel.create({
        data: { code: prefix, name: 'Amendment & Extension Test Hotel' },
      });
      hotels.push(hotel.id);

      const role = await db.role.upsert({
        where: { code: 'ADMIN' },
        create: { code: 'ADMIN', name: 'ADMIN' },
        update: {},
      });
      const staff = await db.staffUser.create({
        data: {
          hotelId: hotel.id,
          username: prefix,
          fullName: 'Test Admin',
          roleId: role.id,
          passwordHash,
        },
      });
      scope = { hotelId: hotel.id, actorId: staff.id, role: 'ADMIN' };
      guestId = (
        await db.guest.create({ data: { hotelId: hotel.id, fullName: 'Test Guest' } })
      ).id;
      typeId = (
        await db.roomType.create({
          data: {
            hotelId: hotel.id,
            code: 'DLX',
            name: 'Deluxe',
            maxAdults: 2,
            maxChildren: 1,
            basePrice: '1000000.00',
          },
        })
      ).id;
      for (const roomNumber of ['101', '102']) {
        const room = await db.room.create({
          data: {
            hotelId: hotel.id,
            roomTypeId: typeId,
            roomNumber,
            floorNumber: 1,
            housekeepingStatus: 'READY',
          },
        });
        roomIds.push(room.id);
      }

      bookings = new ReservationService(new PrismaReservationRepository(db), testEnv);
      stays = new StayService(new PrismaStayRepository(db));
      billing = new BillingService(new PrismaBillingRepository(db));
      blocks = new MaintenanceBlockService(new PrismaMaintenanceRepository(db));
      reports = new ReportService(new PrismaReportRepository(db), testEnv);
      roomTypes = new RoomTypeService(new PrismaRoomTypeRepository(db));

      const build = (prisma: typeof db) =>
        createApp(
          testEnv,
          new PrismaAuthRepository(prisma),
          {
            rooms: new PrismaRoomRepository(prisma),
            roomTypes: new PrismaRoomTypeRepository(prisma),
          },
          new PrismaGuestRepository(prisma),
          new PrismaReservationRepository(prisma),
          new PrismaStayRepository(prisma),
          new PrismaBillingRepository(prisma),
          {
            housekeeping: new PrismaHousekeepingRepository(prisma),
            maintenance: new PrismaMaintenanceRepository(prisma),
          },
          new PrismaReportRepository(prisma),
          undefined,
          undefined,
          undefined,
          undefined,
          new PrismaPaymentQrRepository(prisma),
        );
      app = build(db);
      otherApp = build(second);
      token = (
        await new AuthService(new PrismaAuthRepository(db), testEnv).login({
          username: prefix,
          password: testPassword,
        })
      ).data.accessToken;
    });

    afterEach(async () => {
      if (!db || !hotels.length) return;
      const where = { hotelId: { in: hotels } };
      await db.paymentRequest.deleteMany({ where });
      await db.hotelBankAccount.deleteMany({ where });
      await db.operationsAuditLog.deleteMany({ where });
      await db.maintenanceBlock.deleteMany({ where });
      await db.housekeepingMaterialCompletion.deleteMany({ where });
      await db.housekeepingTask.deleteMany({ where });
      await db.billingAuditLog.deleteMany({ where });
      await db.billingIdempotency.deleteMany({ where });
      await db.payment.deleteMany({ where: { ...where, originalPaymentId: { not: null } } });
      await db.payment.deleteMany({ where });
      await db.folioItem.deleteMany({ where: { ...where, relatedItemId: { not: null } } });
      await db.folioItem.deleteMany({ where });
      await db.folio.deleteMany({ where });
      await db.roomOccupancy.deleteMany({ where });
      await db.roomTransfer.deleteMany({ where });
      await db.stay.deleteMany({ where });
      await db.reservationAuditLog.deleteMany({ where });
      await db.reservationRoomNight.deleteMany({ where: { reservationRoom: where } });
      await db.reservationRoom.deleteMany({ where });
      await db.reservation.deleteMany({ where });
      await db.guestAuditLog.deleteMany({ where });
      await db.guest.deleteMany({ where });
      await db.room.deleteMany({ where });
      await db.roomType.deleteMany({ where });
      await db.authSession.deleteMany({ where: { staffUser: where } });
      await db.staffUser.deleteMany({ where });
      await db.hotel.deleteMany({ where: { id: { in: hotels } } });
    });

    afterAll(async () => {
      await db?.$disconnect();
      await second?.$disconnect();
    });

    it('extends an active stay with G1 pricing, folio debits, idempotency, and concurrent race protection', async () => {
      const booking = await bookings.create(
        scope,
        createReservationBody.parse({
          guestId: guestId.toString(),
          checkInDate: today,
          checkOutDate: addDays(today, 2),
          rooms: [{ roomTypeId: typeId.toString(), quantity: 1, adults: 2 }],
        }),
      );
      await stays.checkin(scope, BigInt(booking.id), BigInt(booking.rooms[0]!.id), {
        roomId: roomIds[0]!.toString(),
      });

      // Raise price after checkin; old nights stay 1,000,000, new nights use 1,250,000 (G1)
      await roomTypes.updateRoomType(scope.hotelId, typeId, { basePrice: '1250000.00' });

      // Consume the second room on future nights so only 1 room remains on [today+2, today+4)
      await bookings.create(
        scope,
        createReservationBody.parse({
          guestId: guestId.toString(),
          checkInDate: addDays(today, 2),
          checkOutDate: addDays(today, 4),
          rooms: [{ roomTypeId: typeId.toString(), quantity: 1, adults: 2 }],
        }),
      );

      // Race extension of booking 1 for final room vs new booking on [today+2, today+4)
      const [extRes, newBookRes] = await Promise.all([
        post(
          `/reservations/${booking.id}/extend`,
          { newCheckOutDate: addDays(today, 4), reason: 'Extend 2 nights' },
          randomUUID(),
          app,
        ),
        post(
          '/reservations',
          {
            guestId: guestId.toString(),
            checkInDate: addDays(today, 2),
            checkOutDate: addDays(today, 4),
            rooms: [{ roomTypeId: typeId.toString(), quantity: 1, adults: 2 }],
          },
          randomUUID(),
          otherApp,
        ),
      ]);
      expect([extRes.status, newBookRes.status].sort()).toEqual([200, 409]);

      if (extRes.status === 200) {
        expect(extRes.body.data).toMatchObject({
          checkOutDate: addDays(today, 4),
          totalNights: 4,
          totalAmount: '4500000.00',
          addedNights: 2,
          addedAmount: '2500000.00',
        });
        const folio = (await billing.getFolio(scope, BigInt(booking.id), true)) as Record<
          string,
          unknown
        >;
        expect(folio.netCharges).toBe('4500000.00');
      }
    });

    it('allows overstay extension catch-up and unblocks room transfer afterwards', async () => {
      const twoDaysAgo = addDays(today, -2);
      const yesterday = addDays(today, -1);
      const tomorrow = addDays(today, 1);

      const booking = await bookings.create(
        scope,
        createReservationBody.parse({
          guestId: guestId.toString(),
          checkInDate: today,
          checkOutDate: addDays(today, 2),
          rooms: [{ roomTypeId: typeId.toString(), quantity: 1, adults: 2 }],
        }),
      );
      const stay = await stays.checkin(scope, BigInt(booking.id), BigInt(booking.rooms[0]!.id), {
        roomId: roomIds[0]!.toString(),
      });

      // Backdate reservation & nights in-place to preserve FolioItem.roomNightId FK while simulating an overstaying guest
      const rrId = BigInt(booking.rooms[0]!.id);
      const existingNights = await db.reservationRoomNight.findMany({
        where: { reservationRoomId: rrId },
        orderBy: { stayDate: 'asc' },
      });
      await db.reservation.update({
        where: { id: BigInt(booking.id) },
        data: { checkInDate: asDate(twoDaysAgo), checkOutDate: asDate(today) },
      });
      await db.reservationRoomNight.update({
        where: { id: existingNights[0]!.id },
        data: { stayDate: asDate(twoDaysAgo) },
      });
      await db.reservationRoomNight.update({
        where: { id: existingNights[1]!.id },
        data: { stayDate: asDate(yesterday) },
      });
      await db.stay.update({
        where: { id: BigInt(stay.stayId) },
        data: { actualCheckinAt: new Date(Date.now() - 2 * 86_400_000) },
      });

      // Overdue stay cannot transfer before extension
      await expect(
        stays.transfer(scope, BigInt(stay.stayId), {
          toRoomId: roomIds[1]!.toString(),
          reason: 'AC noisy',
        }),
      ).rejects.toMatchObject({ code: 'INVALID_ROOM_TRANSFER' });

      // Extend through tomorrow
      const extRes = await post(
        `/reservations/${booking.id}/extend`,
        { newCheckOutDate: tomorrow, reason: 'Guest staying one extra night' },
        randomUUID(),
      );
      expect(extRes.status).toBe(200);
      expect(extRes.body.data.checkOutDate).toBe(tomorrow);

      // Schedule a future maintenance block on room 102 while it is still vacant (MVP rule forbids blocking an occupied room)
      await blocks.create(scope, {
        roomId: roomIds[1]!.toString(),
        startDate: tomorrow,
        endDate: addDays(tomorrow, 1),
        reason: 'Scheduled inspection',
      });

      // Now transfer succeeds because the scheduled block starts on tomorrow (outside [today, tomorrow))
      const transferred = await stays.transfer(scope, BigInt(stay.stayId), {
        toRoomId: roomIds[1]!.toString(),
        reason: 'AC noisy',
      });
      expect(transferred.room.id).toBe(roomIds[1]!.toString());

      // Verify the maintenance block conflict rejects extending into [tomorrow, tomorrow+1)
      const blocked = await post(
        `/reservations/${booking.id}/extend`,
        { newCheckOutDate: addDays(tomorrow, 1), reason: 'Another night' },
        randomUUID(),
      );
      expect(blocked.status).toBe(409);
      expect(blocked.body.error.code).toBe('ROOM_UNDER_MAINTENANCE');
    });

    it('amends a prepaid CONFIRMED reservation under S1/G1, handles negative balance refund, and preserves reports', async () => {
      const checkIn = addDays(today, 5);
      const checkOut = addDays(today, 8);
      const created = await post(
        '/reservations',
        {
          guestId: guestId.toString(),
          checkInDate: checkIn,
          checkOutDate: checkOut,
          rooms: [{ roomTypeId: typeId.toString(), quantity: 1, adults: 2 }],
          initialDeposit: {
            amount: '3000000.00',
            paymentMethod: 'CASH',
            confirmedReceived: true,
          },
        },
        randomUUID(),
      );
      expect(created.status).toBe(201);
      const id = String(created.body.data.id);
      const folioId = String(created.body.data.folioId);

      // Fill the 2nd room on [checkIn, checkOut) so remaining capacity is 0
      await bookings.create(
        scope,
        createReservationBody.parse({
          guestId: guestId.toString(),
          checkInDate: checkIn,
          checkOutDate: checkOut,
          rooms: [{ roomTypeId: typeId.toString(), quantity: 1, adults: 2 }],
        }),
      );

      // Raise basePrice after booking -> overlapping nights stay 1,000,000 (G1)
      await roomTypes.updateRoomType(scope.hotelId, typeId, { basePrice: '1400000.00' });

      // Receptionist cannot reduce charges below deposit (overpayment requires MANAGER/ADMIN)
      await changeRole('RECEPTIONIST');
      const recepRes = await post(
        `/reservations/${id}/amend`,
        {
          checkInDate: addDays(checkIn, 1),
          checkOutDate: addDays(checkIn, 2),
          rooms: [{ roomTypeId: typeId.toString(), quantity: 1, adults: 2 }],
          bookingSource: 'DIRECT',
          reason: 'Guest shortened stay',
        },
        randomUUID(),
      );
      expect(recepRes.status).toBe(403);
      expect(recepRes.body.error.code).toBe('AMENDMENT_REQUIRES_MANAGER');

      // Manager succeeds: keeps night checkIn+1 (1,000,000), voids checkIn and checkIn+2, posts 2 CREDITs (-2,000,000)
      await changeRole('MANAGER');
      const mgrRes = await post(
        `/reservations/${id}/amend`,
        {
          checkInDate: addDays(checkIn, 1),
          checkOutDate: addDays(checkIn, 2),
          rooms: [{ roomTypeId: typeId.toString(), quantity: 1, adults: 2 }],
          bookingSource: 'PHONE',
          notes: 'Only 1 night',
          reason: 'Guest shortened stay',
        },
        randomUUID(),
      );
      expect(mgrRes.status).toBe(200);
      expect(mgrRes.body.data).toMatchObject({
        checkInDate: addDays(checkIn, 1),
        checkOutDate: addDays(checkIn, 2),
        totalNights: 1,
        totalAmount: '1000000.00',
      });

      // Verify CHECK constraint on superseded nights in MySQL
      const allNights = await db.reservationRoomNight.findMany({
        where: { reservationRoom: { reservationId: BigInt(id) } },
      });
      expect(allNights).toHaveLength(3);
      expect(allNights.filter((n) => n.supersededAt === null && n.activeSlot === 1)).toHaveLength(1);
      expect(allNights.filter((n) => n.supersededAt !== null && n.activeSlot === null)).toHaveLength(2);

      // Re-adding the same superseded night date creates a new active row cleanly without P2002
      const reAdd = await post(
        `/reservations/${id}/amend`,
        {
          checkInDate: checkIn,
          checkOutDate: addDays(checkIn, 2),
          rooms: [{ roomTypeId: typeId.toString(), quantity: 1, adults: 2 }],
          bookingSource: 'PHONE',
          reason: 'Guest added first night back',
        },
        randomUUID(),
      );
      expect(reAdd.status).toBe(200);
      expect(reAdd.body.data.totalAmount).toBe('2400000.00'); // 1,000,000 kept + 1,400,000 re-added

      // Check folio outstanding: 2,400,000 netCharges - 3,000,000 deposit = -600,000.00
      const folio = (await billing.getFolio(scope, BigInt(folioId))) as Record<string, unknown>;
      expect(folio.outstandingBalance).toBe('-600000.00');

      // Refund 600,000 from original deposit brings outstanding to 0.00
      const depositId = String(created.body.data.initialPaymentId);
      const refundRes = await post(
        `/payments/${depositId}/refunds`,
        { amount: '600000.00', reason: 'Return excess deposit after amendment', confirmedRefunded: true },
        randomUUID(),
      );
      expect(refundRes.status).toBe(201);
      const settledFolio = (await billing.getFolio(scope, BigInt(folioId))) as Record<
        string,
        unknown
      >;
      expect(settledFolio.outstandingBalance).toBe('0.00');

      // Verify reservation & revenue reports remain consistent
      const revReport = await reports.revenue(scope, {
        startDate: today,
        endDate: addDays(today, 1),
        groupBy: 'day',
      });
      expect(revReport.summary.netBilledCharges).toBe('2400000.00');
      expect(revReport.summary.netCashCollected).toBe('2400000.00');

      // Q4: Verify future booking cannot be marked NO_SHOW
      const noShowErr = await post(`/reservations/${id}/no-show`, { reason: 'Too early' });
      expect(noShowErr.status).toBe(409);
      expect(noShowErr.body.error.code).toBe('INVALID_NO_SHOW_DATE');
      expect((await get(`/reservations/${id}`)).body.data.auditLogs).toHaveLength(2);
    });
  },
);
