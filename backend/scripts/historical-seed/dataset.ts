import { createHash } from 'node:crypto';
import { Prisma, type PrismaClient } from '../../src/generated/prisma/client.js';
import type { Env } from '../../src/config/env.js';
import { hashPassword } from '../../src/shared/utils/password.js';
import { GuestCrypto } from '../../src/modules/guests/guest.crypto.js';
import { asDate, dateOnly, periodEnd } from '../../src/modules/hotels/subscription-calendar.js';
import { dayOffset } from '../phase6/scenario.js';
import { LOCAL_INITIAL_PASSWORD, LOCAL_PASSWORD, LOCAL_PLATFORM_EMAIL } from '../local-seed/catalog.js';
import { isLocalDatabaseName } from '../local-seed/config.js';
import { localStaff } from '../local-seed/staff.js';
import {
  defaultCleaningMaterials,
  housekeepingCatalog,
  localMaterialDefaults,
} from '../local-seed/supply-defaults.js';
import { localPurchaseReceiptNumber } from '../local-seed/receipt-number.js';
import {
  extraInventoryItems,
  HISTORICAL_SEED_VERSION,
  HISTORICAL_WINDOW,
  historicalGuests,
  historicalInventoryCategories,
  historicalServices,
  historicalSuppliers,
  localHotels,
  localPlans,
  localRoomTypes,
  maintenanceTemplates,
  vietnameseRoles,
  type LocalHotelConfig,
} from './catalog.js';

export const sqlIdentifier = (value: string) => {
  if (!/^[A-Za-z0-9_]+$/.test(value)) throw new Error('Unexpected SQL identifier');
  return `\`${value}\``;
};

const atVn = (day: string, time: string) => new Date(`${day}T${time}+07:00`);
const BOOKING_SOURCES = ['DIRECT', 'PHONE', 'EMAIL', 'WALK_IN', 'AGENT', 'OTHER'] as const;

function createRng(seedText: string) {
  const hash = createHash('sha256').update(seedText).digest();
  let state = hash.readUInt32LE(0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicCode(salt: string) {
  return `INN-${createHash('sha256').update(salt).digest('hex').slice(0, 12).toUpperCase()}`;
}

function deterministicUuid(salt: string) {
  const hex = createHash('sha256').update(salt).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function daysBetween(start: string, endInclusive: string): string[] {
  const result: string[] = [];
  for (let current = start; current <= endInclusive; current = dayOffset(current, 1)) {
    result.push(current);
  }
  return result;
}

function dayOfWeek(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

function monthOf(day: string): number {
  return Number(day.slice(5, 7));
}

function clampDateMin(day: string, minDay: string): string {
  return day < minDay ? minDay : day;
}

export async function assertEmptyTarget(
  prisma: PrismaClient,
  env: Env,
  options: { allowRemote?: boolean } = {},
) {
  const target = new URL(env.DATABASE_URL);
  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname);
  if (!options.allowRemote) {
    if (
      !['development', 'test'].includes(env.NODE_ENV) ||
      !localHost ||
      !isLocalDatabaseName(target.pathname.slice(1))
    ) {
      throw new Error('Historical local seed requires a local innvyra database');
    }
  }
  const actual = await prisma.$queryRaw<{ name: string }[]>`SELECT DATABASE() AS name`;
  if (actual[0]?.name !== target.pathname.slice(1)) {
    throw new Error('Seed database connection does not match its target');
  }
  const tables = await prisma.$queryRaw<{ name: string }[]>`
    SELECT TABLE_NAME AS name
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_TYPE = 'BASE TABLE'
      AND TABLE_NAME <> '_prisma_migrations'`;
  for (const table of tables) {
    const rows = await prisma.$queryRawUnsafe<{ n: bigint }[]>(
      `SELECT COUNT(*) AS n FROM ${sqlIdentifier(table.name)}`,
    );
    if (Number(rows[0]!.n) > 0) {
      throw new Error(`Database is not empty (table ${table.name} has rows)`);
    }
  }
}

interface RoomRec {
  id: bigint;
  roomNumber: string;
  floorNumber: number;
  roomTypeId: bigint;
  roomTypeCode: string;
  maxAdults: number;
  maxChildren: number;
  rate: Prisma.Decimal;
  sellable: boolean;
}

interface ItemRec {
  id: bigint;
  code: string;
  name: string;
  unit: string;
  categoryCode: string;
  materialType: 'CONSUMABLE' | 'REUSABLE';
  unitPrice: Prisma.Decimal;
  isActive: boolean;
}

interface PresetLine {
  itemId: bigint;
  itemCode: string;
  quantity: Prisma.Decimal;
  usageBasis: 'PER_ROOM' | 'PER_GUEST';
}

interface PlannedMaintenance {
  room: RoomRec;
  startDate: string;
  endDate: string;
  templateIndex: number;
}

interface PlannedHkMaterial {
  at: Date;
  day: string;
  taskId: bigint;
  roomNumber: string;
  adults: number;
  children: number;
  actorId: bigint;
  presetLines: PresetLine[];
  seqKey: string;
}

type TimelineEvent =
  | {
      at: Date;
      order: number;
      kind: 'RECEIPT';
      receiptNumber: string;
      supplierCode: string;
      notes: string;
      lines: { itemCode: string; quantity: Prisma.Decimal; unitPrice: Prisma.Decimal }[];
      payments: {
        at: Date;
        ratio: number;
        method: 'CASH' | 'BANK_TRANSFER';
        reference?: string;
        notes?: string;
        reversedAt?: Date;
        reversalReason?: string;
      }[];
    }
  | {
      at: Date;
      order: number;
      kind: 'DEPT_ISSUE';
      issueNumber: string;
      department: 'HOUSEKEEPING' | 'FRONT_OFFICE' | 'MAINTENANCE';
      purpose: string;
      notes: string;
      actorId: bigint;
      lines: { itemCode: string; quantity: Prisma.Decimal }[];
    }
  | {
      at: Date;
      order: number;
      kind: 'HK_ISSUE';
      data: PlannedHkMaterial;
    }
  | {
      at: Date;
      order: number;
      kind: 'ADJUSTMENT';
      adjustmentNumber: string;
      itemCode: string;
      delta: Prisma.Decimal;
      reason: string;
      actorId: bigint;
    };

function roomTypeDistribution(config: LocalHotelConfig): string[] {
  if (config.code === 'LOTUS_HCM') {
    return [
      // Floor 1 (101-108)
      'STD_DBL',
      'STD_DBL',
      'STD_DBL',
      'STD_DBL',
      'STD_DBL',
      'STD_DBL',
      'SUP_TWN',
      'SUP_TWN',
      // Floor 2 (201-208)
      'SUP_TWN',
      'SUP_TWN',
      'SUP_TWN',
      'SUP_TWN',
      'DELUXE',
      'DELUXE',
      'DELUXE',
      'DELUXE',
      // Floor 3 (301-308)
      'DELUXE',
      'DELUXE',
      'DELUXE',
      'DELUXE',
      'SUITE',
      'SUITE',
      'SUITE',
      'SUITE',
    ];
  }
  if (config.code === 'OCEAN_DN') {
    return [
      // Floor 1 (101-106)
      'STD_DBL',
      'STD_DBL',
      'STD_DBL',
      'STD_DBL',
      'STD_DBL',
      'SUP_TWN',
      // Floor 2 (201-206)
      'SUP_TWN',
      'SUP_TWN',
      'SUP_TWN',
      'SUP_TWN',
      'DELUXE',
      'DELUXE',
      // Floor 3 (301-306, 306 is OUT_OF_SERVICE)
      'DELUXE',
      'DELUXE',
      'DELUXE',
      'SUITE',
      'SUITE',
      'SUITE',
    ];
  }
  // PINE_DL: 12 rooms across 2 floors (101-106, 201-206)
  return [
    'STD_DBL',
    'STD_DBL',
    'STD_DBL',
    'STD_DBL',
    'SUP_TWN',
    'SUP_TWN',
    'SUP_TWN',
    'DELUXE',
    'DELUXE',
    'DELUXE',
    'SUITE',
    'SUITE',
  ];
}

export async function seedHistoricalQ4Dataset(
  prisma: PrismaClient,
  env: Env,
  progress: (value: string) => void = () => {},
  options: { allowRemote?: boolean } = {},
) {
  await assertEmptyTarget(prisma, env, options);
  if (!env.GUEST_ENCRYPTION_KEY || !env.GUEST_HASH_KEY) {
    throw new Error('Configure persistent guest encryption/hash keys before seeding');
  }

  const masterAt = new Date(HISTORICAL_WINDOW.masterDataAt);
  const crypto = new GuestCrypto(env);
  const [activePasswordHash, initialPasswordHash] = await Promise.all([
    hashPassword(LOCAL_PASSWORD),
    hashPassword(LOCAL_INITIAL_PASSWORD),
  ]);

  progress('Creating Vietnamese roles, platform admin, and subscription plans...');
  await prisma.role.createMany({
    data: vietnameseRoles.map((role) => ({ code: role.code, name: role.name })),
  });
  const roleByCode = new Map(
    (await prisma.role.findMany()).map((role) => [role.code, role.id] as const),
  );

  const platformAdmin = await prisma.platformAdmin.create({
    data: {
      email: LOCAL_PLATFORM_EMAIL,
      fullName: 'Quản trị nền tảng Innvyra',
      passwordHash: activePasswordHash,
      isActive: true,
      createdAt: masterAt,
    },
  });

  const planMap = new Map<
    string,
    { id: bigint; name: string; monthlyPrice: Prisma.Decimal; roomLimit: number; staffLimit: number }
  >();
  for (const plan of localPlans) {
    const created = await prisma.subscriptionPlan.create({
      data: {
        code: plan.code,
        name: plan.name,
        description: 'Quản lý đặt phòng, lưu trú và vận hành khách sạn; thanh toán theo tháng.',
        monthlyPrice: new Prisma.Decimal(plan.monthlyPrice),
        roomLimit: plan.roomLimit,
        staffLimit: plan.staffLimit,
        isActive: plan.isActive,
        createdAt: masterAt,
      },
    });
    await prisma.subscriptionPlanAudit.create({
      data: {
        planId: created.id,
        actorId: platformAdmin.id,
        changes: {
          after: {
            code: created.code,
            name: created.name,
            monthlyPrice: created.monthlyPrice.toFixed(2),
            roomLimit: created.roomLimit,
            staffLimit: created.staffLimit,
          },
        },
        createdAt: masterAt,
      },
    });
    planMap.set(plan.code, {
      id: created.id,
      name: created.name,
      monthlyPrice: created.monthlyPrice,
      roomLimit: created.roomLimit,
      staffLimit: created.staffLimit,
    });
  }

  const allHotelManifests = [];

  for (const [hotelIndex, config] of localHotels.entries()) {
    const rng = createRng(`${HISTORICAL_SEED_VERSION}:${config.code}`);
    const randInt = (min: number, max: number) => min + Math.floor(rng() * (max - min + 1));

    progress(`Seeding ${config.code} (${config.name}): master data, staff, rooms, guests...`);

    // 1. Hotel + Subscriptions
    const hotel = await prisma.hotel.create({
      data: {
        code: config.code,
        name: config.name,
        timezone: 'Asia/Ho_Chi_Minh',
        status: 'ACTIVE',
        contactEmail: `contact.${config.code.toLowerCase()}@example.test`,
        contactPhone: `0280000000${hotelIndex + 1}`,
        address: config.address,
        agreementReference: HISTORICAL_SEED_VERSION,
      },
    });

    // Staff
    const roster = localStaff(config);
    const staffByRole = new Map<string, bigint[]>();
    const primaryStaff = new Map<string, { id: bigint; username: string }>();

    for (const person of roster) {
      const created = await prisma.staffUser.create({
        data: {
          hotelId: hotel.id,
          roleId: roleByCode.get(person.role)!,
          fullName: person.fullName,
          username: person.username,
          email: person.email,
          passwordHash: person.mustChangePassword ? initialPasswordHash : activePasswordHash,
          isActive: person.isActive,
          mustChangePassword: person.mustChangePassword,
          createdAt: masterAt,
        },
      });
      if (person.isActive && !person.mustChangePassword) {
        staffByRole.set(person.role, [...(staffByRole.get(person.role) ?? []), created.id]);
      }
      if (person.primary) {
        primaryStaff.set(person.role, { id: created.id, username: person.username });
      }
    }

    const adminId = primaryStaff.get('ADMIN')!.id;
    const managerIds = staffByRole.get('MANAGER')!;
    const receptionistIds = staffByRole.get('RECEPTIONIST')!;
    const housekeepingIds = staffByRole.get('HOUSEKEEPING')!;
    const accountantIds = staffByRole.get('ACCOUNTANT')!;
    const technicianIds = staffByRole.get('TECHNICIAN')!;
    const managerId = primaryStaff.get('MANAGER')!.id;
    const receptionistId = primaryStaff.get('RECEPTIONIST')!.id;
    const accountantId = primaryStaff.get('ACCOUNTANT')!.id;

    // Platform audits + two non-overlapping subscription periods covering Jul 2026 -> Apr 2027
    await prisma.platformAuditLog.createMany({
      data: [
        {
          hotelId: hotel.id,
          actorId: platformAdmin.id,
          action: 'HOTEL_CREATED',
          changes: { code: hotel.code, name: hotel.name },
          createdAt: masterAt,
        },
        {
          hotelId: hotel.id,
          actorId: platformAdmin.id,
          action: 'HOTEL_ADMIN_CREATED',
          targetStaffUserId: adminId,
          changes: { username: primaryStaff.get('ADMIN')!.username },
          createdAt: masterAt,
        },
      ],
    });

    const period1PlanCode = config.code === 'OCEAN_DN' ? 'LOCAL_STARTER' : config.plan;
    const period1Plan = planMap.get(period1PlanCode)!;
    const period2Plan = planMap.get(config.plan)!;

    const p1Start = '2026-07-16';
    const p1End = periodEnd(p1Start, 3); // 2026-10-15
    const p1 = await prisma.hotelSubscriptionPeriod.create({
      data: {
        hotelId: hotel.id,
        recordedById: platformAdmin.id,
        planId: period1Plan.id,
        planName: period1Plan.name,
        monthlyPrice: period1Plan.monthlyPrice,
        monthCount: 3,
        roomLimit: period1Plan.roomLimit,
        staffLimit: period1Plan.staffLimit,
        startsOn: asDate(p1Start),
        endsOn: p1End,
        feeAmount: period1Plan.monthlyPrice.mul(3),
        currency: 'VND',
        agreementReference: HISTORICAL_SEED_VERSION,
        paymentReference: `SUB-${config.code}-2026Q3`,
        notes: 'Kỳ thuê bao khởi tạo hệ thống Innvyra (3 tháng).',
        createdAt: atVn(p1Start, '09:00:00'),
      },
    });
    const p2Start = dayOffset(dateOnly(p1End), 1); // 2026-10-16
    const p2End = periodEnd(p2Start, 6); // 2027-04-15
    const p2 = await prisma.hotelSubscriptionPeriod.create({
      data: {
        hotelId: hotel.id,
        recordedById: platformAdmin.id,
        planId: period2Plan.id,
        planName: period2Plan.name,
        monthlyPrice: period2Plan.monthlyPrice,
        monthCount: 6,
        roomLimit: period2Plan.roomLimit,
        staffLimit: period2Plan.staffLimit,
        startsOn: asDate(p2Start),
        endsOn: p2End,
        feeAmount: period2Plan.monthlyPrice.mul(6),
        currency: 'VND',
        agreementReference: HISTORICAL_SEED_VERSION,
        paymentReference: `SUB-${config.code}-2026Q4`,
        notes: 'Gia hạn gói thuê bao 6 tháng vận hành ổn định.',
        createdAt: atVn('2026-10-15', '10:00:00'),
      },
    });
    await prisma.platformAuditLog.createMany({
      data: [
        {
          hotelId: hotel.id,
          actorId: platformAdmin.id,
          action: 'SUBSCRIPTION_PERIOD_RECORDED',
          subscriptionPeriodId: p1.id,
          reason: 'Đăng ký sử dụng Innvyra kỳ đầu 3 tháng.',
          changes: { effectiveOn: p1Start, planId: String(period1Plan.id), feeAmount: p1.feeAmount.toFixed(2) },
          createdAt: atVn(p1Start, '09:00:00'),
        },
        {
          hotelId: hotel.id,
          actorId: platformAdmin.id,
          action: 'SUBSCRIPTION_PERIOD_RECORDED',
          subscriptionPeriodId: p2.id,
          reason: 'Gia hạn sử dụng Innvyra 6 tháng tiếp theo.',
          changes: { effectiveOn: p2Start, planId: String(period2Plan.id), feeAmount: p2.feeAmount.toFixed(2) },
          createdAt: atVn('2026-10-15', '10:00:00'),
        },
      ],
    });

    // 2. Room Types & Rooms
    const roomTypeByCode = new Map<
      string,
      { id: bigint; code: string; name: string; maxAdults: number; maxChildren: number; rate: Prisma.Decimal }
    >();
    for (const type of localRoomTypes) {
      const rate = new Prisma.Decimal(Math.round(type.basePrice * config.rateFactor));
      const created = await prisma.roomType.create({
        data: {
          hotelId: hotel.id,
          code: type.code,
          name: type.name,
          description: `Hạng phòng ${type.name} tại ${config.name}.`,
          maxAdults: type.maxAdults,
          maxChildren: type.maxChildren,
          basePrice: rate,
          isActive: true,
          createdAt: masterAt,
          updatedAt: masterAt,
        },
      });
      roomTypeByCode.set(type.code, {
        id: created.id,
        code: type.code,
        name: type.name,
        maxAdults: type.maxAdults,
        maxChildren: type.maxChildren,
        rate,
      });
    }

    const dist = roomTypeDistribution(config);
    const rooms: RoomRec[] = [];
    for (let index = 0; index < config.rooms; index++) {
      const floor = Math.floor(index / config.perFloor) + 1;
      const roomNumber = String(floor * 100 + (index % config.perFloor) + 1);
      const rt = roomTypeByCode.get(dist[index]!)!;
      // Keep 1 room OUT_OF_SERVICE on OCEAN_DN (room 306) to demonstrate OOS status cleanly
      const isOutOfService = config.code === 'OCEAN_DN' && index === config.rooms - 1;
      const created = await prisma.room.create({
        data: {
          hotelId: hotel.id,
          roomTypeId: rt.id,
          roomNumber,
          floorNumber: floor,
          physicalStatus: isOutOfService ? 'OUT_OF_SERVICE' : 'ACTIVE',
          maintenanceManaged: false,
          housekeepingStatus: 'READY',
          notes: isOutOfService
            ? 'Tạm ngừng phục vụ để nâng cấp nội thất định kỳ.'
            : `Phòng ${roomNumber} - Tầng ${floor} (${rt.name})`,
          isActive: true,
          createdAt: masterAt,
          updatedAt: masterAt,
        },
      });
      rooms.push({
        id: created.id,
        roomNumber,
        floorNumber: floor,
        roomTypeId: rt.id,
        roomTypeCode: rt.code,
        maxAdults: rt.maxAdults,
        maxChildren: rt.maxChildren,
        rate: rt.rate,
        sellable: !isOutOfService,
      });
    }
    // Retired room (inactive, never booked)
    await prisma.room.create({
      data: {
        hotelId: hotel.id,
        roomTypeId: roomTypeByCode.get('STD_DBL')!.id,
        roomNumber: config.retiredRoom.number,
        floorNumber: config.retiredRoom.floor,
        physicalStatus: 'ACTIVE',
        maintenanceManaged: false,
        housekeepingStatus: 'READY',
        notes: config.retiredRoom.notes,
        isActive: false,
        createdAt: masterAt,
        updatedAt: masterAt,
      },
    });
    const sellableRooms = rooms.filter((r) => r.sellable);

    // 3. Guests (strictly disjoint from staff fullNames)
    const targetGuestCount = config.code === 'LOTUS_HCM' ? 44 : config.code === 'OCEAN_DN' ? 30 : 22;
    const guestIds: bigint[] = [];
    for (let index = 0; index < targetGuestCount; index++) {
      const def = historicalGuests[index]!;
      const docNum =
        def.documentType === 'PASSPORT'
          ? `PP${config.code.slice(0, 2)}${String(100001 + index)}`
          : `0${79 - hotelIndex * 10}${82 + (index % 18)}${String(100001 + index)}`;
      const guest = await prisma.guest.create({
        data: {
          hotelId: hotel.id,
          fullName: def.fullName,
          phone:
            def.nationality === 'Việt Nam'
              ? `09${hotelIndex + 1}${String(1000000 + index * 137).slice(0, 7)}`
              : `+849${hotelIndex + 5}${String(2000000 + index * 211).slice(0, 7)}`,
          email: `khach.${config.code.toLowerCase()}.${index + 1}@example.test`,
          dateOfBirth: asDate(
            `${1978 + (index % 22)}-${String(1 + (index % 12)).padStart(2, '0')}-${String(1 + (index % 27)).padStart(2, '0')}`,
          ),
          gender: def.gender,
          nationality: def.nationality,
          documentType: def.documentType,
          documentNumberCiphertext: crypto.encrypt(hotel.id, docNum),
          documentNumberHash: crypto.fingerprint(hotel.id, docNum),
          address: `${def.street}, ${def.city}`,
          notes: def.notes,
          createdAt: masterAt,
          updatedAt: masterAt,
        },
      });
      await prisma.guestAuditLog.create({
        data: {
          hotelId: hotel.id,
          guestId: guest.id,
          actorId: receptionistId,
          action: 'CREATE',
          changedFields: ['fullName', 'phone', 'email', 'documentType', 'documentNumber'],
          createdAt: masterAt,
        },
      });
      guestIds.push(guest.id);
    }

    // 4. Services
    const serviceByCode = new Map<string, { id: bigint; name: string; unit: string; price: Prisma.Decimal }>();
    for (const def of historicalServices) {
      const created = await prisma.service.create({
        data: {
          hotelId: hotel.id,
          code: def.code,
          name: def.name,
          unit: def.unit,
          price: new Prisma.Decimal(def.price),
          description: def.description,
          isActive: true,
          createdAt: masterAt,
          updatedAt: masterAt,
        },
      });
      serviceByCode.set(def.code, {
        id: created.id,
        name: created.name,
        unit: created.unit,
        price: created.price,
      });
      await prisma.billingAuditLog.create({
        data: {
          hotelId: hotel.id,
          actorId: adminId,
          action: 'SERVICE_CREATED',
          entityId: created.id,
          createdAt: masterAt,
        },
      });
    }
    const allServicesList = [...serviceByCode.values()];

    // 5. Inventory Master Data (Categories, Suppliers, Items, Presets)
    const categoryByCode = new Map<string, bigint>();
    for (const cat of historicalInventoryCategories) {
      const created = await prisma.inventoryCategory.create({
        data: {
          hotelId: hotel.id,
          code: cat.code,
          name: cat.name,
          description: cat.description,
          isActive: true,
          createdAt: masterAt,
          updatedAt: masterAt,
        },
      });
      categoryByCode.set(cat.code, created.id);
    }

    const supplierByCode = new Map<string, bigint>();
    for (const [sIdx, sup] of historicalSuppliers.entries()) {
      const created = await prisma.supplier.create({
        data: {
          hotelId: hotel.id,
          code: sup.code,
          name: `${sup.baseName} · ${config.city}`,
          contactPerson: sup.contactPerson,
          phone: `02838${hotelIndex}${sIdx}${String(1122 + sIdx * 111)}`,
          email: `${sup.code.toLowerCase()}.${config.code.toLowerCase()}@example.test`,
          address: `Khu cung ứng khách sạn, ${config.city}`,
          notes: sup.notes,
          isActive: true,
          createdAt: masterAt,
          updatedAt: masterAt,
        },
      });
      supplierByCode.set(sup.code, created.id);
    }

    const sizeFactor = Math.max(sellableRooms.length, 1) / 24;
    const itemByCode = new Map<string, ItemRec>();

    // Core legacy-compatible items ITEM_1..ITEM_6
    const coreSpecs = [
      {
        ...localMaterialDefaults[0],
        unit: 'cái',
        minStock: Math.max(8, Math.round(24 * sizeFactor)),
        unitPrice: '75000',
        description:
          'Tham chiếu 1 khăn tắm/khách; thay, thu hồi và giặt theo quy trình đồ vải, không tiêu hao mỗi lượt dọn.',
      },
      {
        ...localMaterialDefaults[1],
        unit: 'chai',
        minStock: Math.max(20, Math.round(60 * sizeFactor)),
        unitPrice: '5000',
        description: 'Gợi ý 1 dầu gội mini/khách; chỉ xuất số chai thực cấp mới.',
      },
      {
        ...localMaterialDefaults[2],
        unit: 'cái',
        minStock: Math.max(20, Math.round(60 * sizeFactor)),
        unitPrice: '4500',
        description:
          'Gợi ý 1 bàn chải/khách; kem đánh răng theo mã riêng, chọn sản phẩm phù hợp độ tuổi.',
      },
      {
        ...localMaterialDefaults[3],
        unit: 'ml',
        minStock: Math.max(2000, Math.round(6000 * sizeFactor)),
        unitPrice: '45',
        description: 'Nước lau sàn dự phòng dùng cho vệ sinh khu vực chung và hành lang.',
      },
      {
        ...localMaterialDefaults[4],
        unit: 'ml',
        minStock: Math.max(2000, Math.round(5000 * sizeFactor)),
        unitPrice: '55',
        description: 'Dung dịch tẩy rửa chuyên dụng vệ sinh thiết bị phòng tắm.',
      },
      {
        ...localMaterialDefaults[5],
        unit: 'ml',
        minStock: Math.max(500, Math.round(1500 * sizeFactor)),
        unitPrice: '120',
        description: 'Tinh dầu sả chanh khử mùi tạo hương thơm cho phòng khách.',
      },
    ];

    for (const spec of coreSpecs) {
      const created = await prisma.inventoryItem.create({
        data: {
          hotelId: hotel.id,
          categoryId: categoryByCode.get(spec.category)!,
          code: spec.code,
          name: spec.name,
          unit: spec.unit,
          materialType: spec.materialType,
          description: spec.description,
          currentStock: new Prisma.Decimal(0),
          minStockLevel: new Prisma.Decimal(spec.minStock),
          isActive: true,
          createdAt: masterAt,
          updatedAt: masterAt,
        },
      });
      itemByCode.set(spec.code, {
        id: created.id,
        code: spec.code,
        name: spec.name,
        unit: spec.unit,
        categoryCode: spec.category,
        materialType: spec.materialType,
        unitPrice: new Prisma.Decimal(spec.unitPrice),
        isActive: true,
      });
    }

    for (const def of housekeepingCatalog) {
      const created = await prisma.inventoryItem.create({
        data: {
          hotelId: hotel.id,
          categoryId: categoryByCode.get(def.category)!,
          code: def.code,
          name: def.name,
          unit: def.unit,
          materialType: def.materialType,
          description: def.description,
          currentStock: new Prisma.Decimal(0),
          minStockLevel: new Prisma.Decimal(Math.max(1, Math.round(def.minStock * sizeFactor))),
          isActive: true,
          createdAt: masterAt,
          updatedAt: masterAt,
        },
      });
      itemByCode.set(def.code, {
        id: created.id,
        code: def.code,
        name: def.name,
        unit: def.unit,
        categoryCode: def.category,
        materialType: def.materialType,
        unitPrice: new Prisma.Decimal(def.unitPrice),
        isActive: true,
      });
    }

    for (const def of extraInventoryItems) {
      const created = await prisma.inventoryItem.create({
        data: {
          hotelId: hotel.id,
          categoryId: categoryByCode.get(def.category)!,
          code: def.code,
          name: def.name,
          unit: def.unit,
          materialType: def.materialType,
          description: def.description,
          currentStock: new Prisma.Decimal(0),
          minStockLevel: new Prisma.Decimal(Math.max(2, Math.round(def.minStock * sizeFactor))),
          isActive: true,
          createdAt: masterAt,
          updatedAt: masterAt,
        },
      });
      itemByCode.set(def.code, {
        id: created.id,
        code: def.code,
        name: def.name,
        unit: def.unit,
        categoryCode: def.category,
        materialType: def.materialType,
        unitPrice: new Prisma.Decimal(def.unitPrice),
        isActive: true,
      });
    }

    const allItemsList = [...itemByCode.values()];
    const itemById = new Map(allItemsList.map((item) => [item.id, item] as const));
    const presetsByRoomTypeCode = new Map<string, PresetLine[]>();

    for (const rt of roomTypeByCode.values()) {
      const lines = defaultCleaningMaterials(rt, allItemsList);
      await prisma.housekeepingMaterialPreset.createMany({
        data: lines.map((line) => ({
          hotelId: hotel.id,
          roomTypeId: rt.id,
          itemId: BigInt(line.itemId),
          quantity: new Prisma.Decimal(line.quantity),
          usageBasis: line.usageBasis,
        })),
      });
      presetsByRoomTypeCode.set(
        rt.code,
        lines.map((line) => {
          const item = itemById.get(BigInt(line.itemId))!;
          return {
            itemId: item.id,
            itemCode: item.code,
            quantity: new Prisma.Decimal(line.quantity),
            usageBasis: line.usageBasis,
          };
        }),
      );
    }

    // 6. Calendar Occupancy Allocator + Historical Maintenance Blocks (2 per month: Oct, Nov, Dec)
    const occupiedGrid = new Map<bigint, Set<string>>();
    for (const room of sellableRooms) occupiedGrid.set(room.id, new Set<string>());

    const isFree = (roomId: bigint, start: string, nights: number) => {
      const set = occupiedGrid.get(roomId)!;
      for (let i = 0; i < nights; i++) {
        if (set.has(dayOffset(start, i))) return false;
      }
      return true;
    };
    const markBusy = (roomId: bigint, start: string, nights: number) => {
      const set = occupiedGrid.get(roomId)!;
      for (let i = 0; i < nights; i++) set.add(dayOffset(start, i));
    };

    const plannedMaint: PlannedMaintenance[] = [
      { room: sellableRooms[1 % sellableRooms.length]!, startDate: '2026-10-07', endDate: '2026-10-09', templateIndex: 0 },
      { room: sellableRooms[5 % sellableRooms.length]!, startDate: '2026-10-20', endDate: '2026-10-22', templateIndex: 1 },
      { room: sellableRooms[2 % sellableRooms.length]!, startDate: '2026-11-06', endDate: '2026-11-08', templateIndex: 2 },
      { room: sellableRooms[7 % sellableRooms.length]!, startDate: '2026-11-19', endDate: '2026-11-21', templateIndex: 3 },
      { room: sellableRooms[3 % sellableRooms.length]!, startDate: '2026-12-03', endDate: '2026-12-05', templateIndex: 4 },
      { room: sellableRooms[8 % sellableRooms.length]!, startDate: '2026-12-10', endDate: '2026-12-12', templateIndex: 5 },
    ];

    for (const [mIdx, maint] of plannedMaint.entries()) {
      markBusy(maint.room.id, maint.startDate, 2);
      const tmpl = maintenanceTemplates[maint.templateIndex]!;
      const techId = technicianIds[mIdx % technicianIds.length]!;
      const mgrId = managerIds[mIdx % managerIds.length]!;
      const repId = receptionistIds[mIdx % receptionistIds.length]!;
      const reportedAt = atVn(maint.startDate, '08:30:00');
      const assignedAt = atVn(maint.startDate, '08:45:00');
      const startedAt = atVn(maint.startDate, '09:15:00');
      const blockCreatedAt = atVn(maint.startDate, '09:00:00');
      const resolvedAt = atVn(maint.endDate, '09:00:00');
      const releasedAt = atVn(maint.endDate, '09:30:00');
      const closedAt = atVn(maint.endDate, '09:45:00');

      const ticket = await prisma.maintenanceTicket.create({
        data: {
          hotelId: hotel.id,
          roomId: maint.room.id,
          title: tmpl.title,
          description: tmpl.description,
          priority: tmpl.priority,
          status: 'CLOSED',
          reportedBy: repId,
          assignedTo: techId,
          resolvedBy: techId,
          reportedAt,
          startedAt,
          resolvedAt,
          closedAt,
          resolutionNotes: tmpl.resolutionNotes,
          createdAt: reportedAt,
          updatedAt: closedAt,
        },
      });
      const block = await prisma.maintenanceBlock.create({
        data: {
          hotelId: hotel.id,
          roomId: maint.room.id,
          maintenanceTicketId: ticket.id,
          startDate: asDate(maint.startDate),
          endDate: asDate(maint.endDate),
          status: 'RELEASED',
          reason: tmpl.blockReason,
          createdBy: mgrId,
          releasedBy: mgrId,
          releasedAt,
          createdAt: blockCreatedAt,
          updatedAt: releasedAt,
        },
      });
      await prisma.operationsAuditLog.createMany({
        data: [
          { hotelId: hotel.id, actorId: repId, ticketId: ticket.id, action: 'TICKET_REPORTED', fromStatus: null, toStatus: 'OPEN', notes: tmpl.title, createdAt: reportedAt },
          { hotelId: hotel.id, actorId: mgrId, ticketId: ticket.id, action: 'TICKET_ASSIGNED', fromStatus: 'OPEN', toStatus: 'ASSIGNED', notes: 'Phân công kỹ thuật viên xử lý.', createdAt: assignedAt },
          { hotelId: hotel.id, actorId: techId, ticketId: ticket.id, action: 'TICKET_START', fromStatus: 'ASSIGNED', toStatus: 'IN_PROGRESS', notes: 'Bắt đầu kiểm tra và khắc phục sự cố.', createdAt: startedAt },
          { hotelId: hotel.id, actorId: mgrId, blockId: block.id, action: 'BLOCK_CREATED', fromStatus: null, toStatus: 'ACTIVE', notes: tmpl.blockReason, createdAt: blockCreatedAt },
          { hotelId: hotel.id, actorId: techId, ticketId: ticket.id, action: 'TICKET_RESOLVE', fromStatus: 'IN_PROGRESS', toStatus: 'RESOLVED', notes: tmpl.resolutionNotes, createdAt: resolvedAt },
          { hotelId: hotel.id, actorId: mgrId, blockId: block.id, action: 'BLOCK_RELEASE', fromStatus: 'ACTIVE', toStatus: 'RELEASED', notes: 'Hoàn tất bảo trì, mở lại phòng sẵn sàng phục vụ.', createdAt: releasedAt },
          { hotelId: hotel.id, actorId: mgrId, ticketId: ticket.id, action: 'TICKET_CLOSE', fromStatus: 'RESOLVED', toStatus: 'CLOSED', notes: 'Đã nghiệm thu kỹ thuật và đóng phiếu.', createdAt: closedAt },
        ],
      });
    }

    // 7. Generate Historical Checked-Out Reservations + Stays + Folios + Payments + Housekeeping across Oct, Nov, Dec 1-15
    progress(`Seeding ${config.code}: Q4 reservations, stays, folios, payments, and housekeeping...`);
    const stayDays = daysBetween(HISTORICAL_WINDOW.startDate, '2026-12-14'); // latest check-in Dec 14 -> check-out Dec 15
    const plannedHkMaterials: PlannedHkMaterial[] = [];

    let resSeq = 0;
    let checkedOutCount = 0;
    let cancelledCount = 0;
    let noShowCount = 0;
    let transferCount = 0;
    const transfersPerMonth = new Map<number, number>([
      [10, 0],
      [11, 0],
      [12, 0],
    ]);
    const refundsPerMonth = new Map<number, number>([
      [10, 0],
      [11, 0],
      [12, 0],
    ]);
    const debitAdjPerMonth = new Map<number, number>([
      [10, 0],
      [11, 0],
      [12, 0],
    ]);

    for (const day of stayDays) {
      const m = monthOf(day);
      const dow = dayOfWeek(day);
      const isWeekend = dow === 5 || dow === 6; // Fri, Sat
      const maxRemainingNights = Math.round(
        (asDate(HISTORICAL_WINDOW.endDate).getTime() - asDate(day).getTime()) / 86400000,
      );
      if (maxRemainingNights < 1) continue;

      // Realistic Q4 seasonal occupancy targets: Oct ~46%, Nov ~56%, Dec 1-14 ~64%
      const baseRate = m === 10 ? 0.43 : m === 11 ? 0.52 : 0.6;
      const weekendBoost = isWeekend ? 0.16 : 0;
      const jitter = (rng() - 0.5) * 0.08;
      const targetOcc = Math.min(0.85, Math.max(0.28, baseRate + weekendBoost + jitter));
      const targetOccupiedCount = Math.max(2, Math.round(sellableRooms.length * targetOcc));

      const currentlyOccupied = sellableRooms.filter((r) => occupiedGrid.get(r.id)!.has(day)).length;
      let needed = targetOccupiedCount - currentlyOccupied;

      while (needed > 0) {
        // Choose stay length: 1..4 nights (avg ~2.4 nights), capped by Dec 15 checkout
        const lengthRoll = rng();
        const rawNights =
          lengthRoll < 0.22 ? 1 : lengthRoll < 0.62 ? 2 : lengthRoll < 0.88 ? 3 : 4;
        const nights = Math.min(rawNights, maxRemainingNights);
        const endsOn = dayOffset(day, nights);

        // Find available rooms for [day, day + nights - 1]
        const candidates = sellableRooms.filter((r) => isFree(r.id, day, nights));
        if (!candidates.length) break;

        // Pick a primary room randomly (weighted slightly toward Standard/Superior/Deluxe)
        const room1 = candidates[Math.floor(rng() * candidates.length)]!;

        // Decide if 2-room booking (~12% when >=2 rooms needed and same-type pair available)
        const sameTypePeers = candidates.filter(
          (r) => r.id !== room1.id && r.roomTypeId === room1.roomTypeId,
        );
        const makeMultiRoom = needed >= 2 && sameTypePeers.length > 0 && rng() < 0.14;
        const selectedRooms: RoomRec[] = makeMultiRoom ? [room1, sameTypePeers[0]!] : [room1];

        // Decide if Room Transfer (2 per hotel per month, single-room stay with >= 2 nights & free peer of same type)
        const wantTransfer =
          !makeMultiRoom &&
          nights >= 2 &&
          (transfersPerMonth.get(m) ?? 0) < 2 &&
          sameTypePeers.length > 0 &&
          ((m === 10 && day >= '2026-10-08') ||
            (m === 11 && day >= '2026-11-08') ||
            (m === 12 && day >= '2026-12-03'));

        let transferFromRoom: RoomRec | null = null;
        let transferToRoom: RoomRec | null = null;
        if (wantTransfer) {
          transferFromRoom = room1;
          transferToRoom = sameTypePeers[0]!;
          // Reserve BOTH rooms across the entire stay so neither overlapping_stays nor report conflicts can ever occur
          markBusy(transferFromRoom.id, day, nights);
          markBusy(transferToRoom.id, day, nights);
          transfersPerMonth.set(m, (transfersPerMonth.get(m) ?? 0) + 1);
          transferCount++;
        } else {
          for (const r of selectedRooms) markBusy(r.id, day, nights);
        }

        needed -= selectedRooms.length;
        resSeq++;
        checkedOutCount++;

        const guestId = guestIds[(resSeq * 7 + hotelIndex * 3) % guestIds.length]!;
        const bookingSource = BOOKING_SOURCES[(resSeq + hotelIndex) % BOOKING_SOURCES.length]!;
        const recCreator = receptionistIds[resSeq % receptionistIds.length]!;
        const recCheckout = receptionistIds[(resSeq + 1) % receptionistIds.length]!;
        const accActor = accountantIds[resSeq % accountantIds.length]!;
        const mgrActor = managerIds[resSeq % managerIds.length]!;
        const hkActor = housekeepingIds[resSeq % housekeepingIds.length]!;

        // Booking createdAt strictly inside [2026-10-01, day] and strictly before check-in
        const leadDays = bookingSource === 'WALK_IN' ? 0 : randInt(1, 4);
        const bookedDay = clampDateMin(dayOffset(day, -leadDays), HISTORICAL_WINDOW.startDate);
        const createdAt =
          bookedDay === day
            ? atVn(day, '09:30:00')
            : atVn(bookedDay, `${String(9 + (resSeq % 8)).padStart(2, '0')}:15:00`);

        const checkinAt = atVn(day, `${String(14 + (resSeq % 3)).padStart(2, '0')}:${resSeq % 2 ? '15' : '00'}:00`);
        const postedAt = new Date(checkinAt.getTime() + 5 * 60_000);
        const checkoutAt = atVn(endsOn, `${resSeq % 2 ? '11:00' : '10:30'}:00`);
        const paidAt = new Date(checkoutAt.getTime() - 15 * 60_000);

        const totalRoomAmount = selectedRooms.reduce(
          (sum, r) => sum.add(r.rate.mul(nights)),
          new Prisma.Decimal(0),
        );

        const reservation = await prisma.reservation.create({
          data: {
            hotelId: hotel.id,
            confirmationCode: deterministicCode(`${HISTORICAL_SEED_VERSION}:${config.code}:R:${resSeq}`),
            bookerGuestId: guestId,
            checkInDate: asDate(day),
            checkOutDate: asDate(endsOn),
            status: 'CHECKED_OUT',
            bookingSource,
            totalAmount: totalRoomAmount,
            currency: 'VND',
            notes: makeMultiRoom
              ? 'Đoàn khách gia đình / nhóm công tác đặt nhiều phòng.'
              : 'Khách đã hoàn tất lưu trú và thanh toán đầy đủ.',
            createdBy: recCreator,
            createdAt,
            updatedAt: checkoutAt,
          },
        });

        const hasDeposit = bookingSource !== 'WALK_IN' && resSeq % 2 === 0;
        const depositAt = new Date(createdAt.getTime() + 15 * 60_000);
        const folioOpenedAt = hasDeposit ? depositAt : postedAt;

        const folio = await prisma.folio.create({
          data: {
            hotelId: hotel.id,
            reservationId: reservation.id,
            currency: 'VND',
            status: 'CLOSED',
            openedAt: folioOpenedAt,
            closedAt: checkoutAt,
            createdAt: folioOpenedAt,
            updatedAt: checkoutAt,
          },
        });

        const billingAudits: Prisma.BillingAuditLogCreateManyInput[] = [
          {
            hotelId: hotel.id,
            actorId: hasDeposit ? recCreator : accActor,
            action: 'FOLIO_OPENED',
            entityId: folio.id,
            createdAt: folioOpenedAt,
          },
        ];

        let totalDebits = new Prisma.Decimal(0);
        let firstStayId: bigint | null = null;

        for (const [roomPos, assignedRoom] of selectedRooms.entries()) {
          const finalRoom = transferToRoom ?? assignedRoom;
          const adults = Math.min(finalRoom.maxAdults, 1 + ((resSeq + roomPos) % Math.max(finalRoom.maxAdults, 1)));
          const children = finalRoom.maxChildren > 0 && resSeq % 4 === 0 ? 1 : 0;

          const rr = await prisma.reservationRoom.create({
            data: {
              hotelId: hotel.id,
              reservationId: reservation.id,
              roomTypeId: finalRoom.roomTypeId,
              roomId: finalRoom.id,
              adults,
              children,
              createdAt,
              updatedAt: checkoutAt,
            },
          });

          const stay = await prisma.stay.create({
            data: {
              hotelId: hotel.id,
              roomTypeId: finalRoom.roomTypeId,
              reservationRoomId: rr.id,
              currentRoomId: finalRoom.id,
              status: 'CHECKED_OUT',
              actualCheckinAt: checkinAt,
              actualCheckoutAt: checkoutAt,
              checkinStaffId: recCreator,
              checkoutStaffId: recCheckout,
              checkinNotes: 'Đã xác nhận giấy tờ tùy thân và bàn giao thẻ phòng.',
              checkoutNotes: 'Đã kiểm tra phòng và thu hồi thẻ khóa.',
              createdAt: checkinAt,
              updatedAt: checkoutAt,
            },
          });
          if (!firstStayId) firstStayId = stay.id;

          if (transferFromRoom && transferToRoom && roomPos === 0) {
            const transferDay = dayOffset(day, 1);
            const transferAt = atVn(transferDay, '10:30:00');
            await prisma.roomTransfer.create({
              data: {
                hotelId: hotel.id,
                roomTypeId: finalRoom.roomTypeId,
                stayId: stay.id,
                fromRoomId: transferFromRoom.id,
                toRoomId: transferToRoom.id,
                transferredAt: transferAt,
                transferredBy: recCreator,
                reason: 'Khách đề nghị chuyển sang phòng yên tĩnh hơn cùng hạng.',
                createdAt: transferAt,
              },
            });
          }

          // Room nights + ROOM_NIGHT folio items
          for (let n = 0; n < nights; n++) {
            const stayDateStr = dayOffset(day, n);
            const nightRow = await prisma.reservationRoomNight.create({
              data: {
                reservationRoomId: rr.id,
                stayDate: asDate(stayDateStr),
                nightlyRate: finalRoom.rate,
                activeSlot: 1,
                createdAt,
              },
            });
            const nightAmount = finalRoom.rate.toDecimalPlaces(0);
            await prisma.folioItem.create({
              data: {
                hotelId: hotel.id,
                folioId: folio.id,
                entryType: 'DEBIT',
                sourceType: 'ROOM_NIGHT',
                sourceId: nightRow.id,
                roomNightId: nightRow.id,
                amount: nightAmount,
                description: `Tiền phòng ${finalRoom.roomNumber} ngày ${stayDateStr}`,
                createdBy: accActor,
                createdAt: postedAt,
              },
            });
            totalDebits = totalDebits.add(nightAmount);
          }

          // Turnover housekeeping task after checkout (every room checked out gets cleaned & inspected!)
          const hkStartAt = new Date(checkoutAt.getTime() + 10 * 60_000);
          const hkCompleteAt = new Date(checkoutAt.getTime() + 45 * 60_000);
          const hkInspectAt = new Date(checkoutAt.getTime() + 55 * 60_000);
          const workToken = deterministicUuid(`hk:${config.code}:${resSeq}:${roomPos}`);

          const hkTask = await prisma.housekeepingTask.create({
            data: {
              hotelId: hotel.id,
              roomId: finalRoom.id,
              activeRoomId: null,
              assignedTo: hkActor,
              createdBy: recCheckout,
              taskType: 'TURNOVER_CLEANING',
              status: 'COMPLETED',
              priority: nights >= 3 ? 'HIGH' : 'NORMAL',
              notes: `Dọn phòng sau khi khách trả phòng ${finalRoom.roomNumber}.`,
              workToken,
              startedAt: hkStartAt,
              completedAt: hkCompleteAt,
              inspectedAt: hkInspectAt,
              inspectedBy: mgrActor,
              createdAt: checkoutAt,
              updatedAt: hkInspectAt,
            },
          });

          await prisma.operationsAuditLog.createMany({
            data: [
              { hotelId: hotel.id, actorId: recCheckout, taskId: hkTask.id, action: 'TASK_CREATED', fromStatus: null, toStatus: 'PENDING', notes: 'Tự động tạo yêu cầu dọn phòng sau trả phòng.', createdAt: checkoutAt },
              { hotelId: hotel.id, actorId: mgrActor, taskId: hkTask.id, action: 'TASK_ASSIGNED', fromStatus: 'PENDING', toStatus: 'PENDING', notes: 'Phân công nhân viên buồng phòng thực hiện.', createdAt: new Date(checkoutAt.getTime() + 4 * 60_000) },
              { hotelId: hotel.id, actorId: hkActor, taskId: hkTask.id, action: 'TASK_START', fromStatus: 'PENDING', toStatus: 'IN_PROGRESS', notes: 'Bắt đầu làm vệ sinh phòng.', createdAt: hkStartAt },
              { hotelId: hotel.id, actorId: hkActor, taskId: hkTask.id, action: 'TASK_COMPLETE', fromStatus: 'IN_PROGRESS', toStatus: 'AWAITING_INSPECTION', notes: 'Hoàn tất dọn phòng, chờ quản lý nghiệm thu.', createdAt: hkCompleteAt },
              { hotelId: hotel.id, actorId: mgrActor, taskId: hkTask.id, action: 'INSPECTION_PASSED', fromStatus: 'AWAITING_INSPECTION', toStatus: 'COMPLETED', notes: 'Phòng đạt chuẩn vệ sinh, sẵn sàng đón khách.', createdAt: hkInspectAt },
            ],
          });

          // Track housekeeping consumable materials for ~30% of turnovers (creates HousekeepingMaterialCompletion + StockIssue chronologically!)
          if ((resSeq + roomPos) % 3 === 0) {
            const presets = presetsByRoomTypeCode.get(finalRoom.roomTypeCode) ?? [];
            if (presets.length > 0) {
              plannedHkMaterials.push({
                at: hkCompleteAt,
                day: endsOn,
                taskId: hkTask.id,
                roomNumber: finalRoom.roomNumber,
                adults,
                children,
                actorId: hkActor,
                presetLines: presets,
                seqKey: `${config.code}-${resSeq}-${roomPos}`,
              });
            }
          }
        }

        // Service orders (~70% of stays)
        if (resSeq % 10 !== 0 && resSeq % 10 !== 4) {
          const serviceAt = atVn(day, '18:30:00');
          const primaryService = allServicesList[resSeq % allServicesList.length]!;
          const secondaryService =
            resSeq % 3 === 0 ? allServicesList[(resSeq + 2) % allServicesList.length]! : null;
          const chosenServices =
            secondaryService && secondaryService.id !== primaryService.id
              ? [primaryService, secondaryService]
              : [primaryService];

          const order = await prisma.serviceOrder.create({
            data: {
              hotelId: hotel.id,
              reservationId: reservation.id,
              stayId: firstStayId!,
              status: 'COMPLETED',
              notes: 'Khách đặt dịch vụ trong thời gian lưu trú.',
              createdBy: recCreator,
              completedBy: recCreator,
              completedAt: new Date(serviceAt.getTime() + 20 * 60_000),
              createdAt: serviceAt,
              updatedAt: new Date(serviceAt.getTime() + 20 * 60_000),
            },
          });
          billingAudits.push(
            { hotelId: hotel.id, actorId: recCreator, action: 'ORDER_REQUESTED', entityId: order.id, createdAt: serviceAt },
            { hotelId: hotel.id, actorId: recCreator, action: 'ORDER_COMPLETED', entityId: order.id, createdAt: new Date(serviceAt.getTime() + 20 * 60_000) },
          );

          for (const [sPos, srv] of chosenServices.entries()) {
            const qty = srv.unit === 'chai' ? 2 : srv.unit === 'kg' ? 2 : sPos === 0 ? Math.min(2, nights) : 1;
            const lineTotal = srv.price.mul(qty).toDecimalPlaces(0);
            const soi = await prisma.serviceOrderItem.create({
              data: {
                hotelId: hotel.id,
                serviceOrderId: order.id,
                serviceId: srv.id,
                nameSnapshot: srv.name,
                unitSnapshot: srv.unit,
                quantity: qty,
                unitPriceSnapshot: srv.price,
                lineTotal,
                createdAt: serviceAt,
              },
            });
            await prisma.folioItem.create({
              data: {
                hotelId: hotel.id,
                folioId: folio.id,
                entryType: 'DEBIT',
                sourceType: 'SERVICE_ORDER_ITEM',
                sourceId: soi.id,
                serviceOrderItemId: soi.id,
                amount: lineTotal,
                description: `${srv.name} x${qty}`,
                createdBy: recCreator,
                createdAt: new Date(serviceAt.getTime() + 20 * 60_000),
              },
            });
            totalDebits = totalDebits.add(lineTotal);
          }
        }

        // Occasional Manual DEBIT adjustment (2 per hotel per month: e.g., late checkout surcharge)
        if ((debitAdjPerMonth.get(m) ?? 0) < 2 && resSeq % 11 === 3) {
          debitAdjPerMonth.set(m, (debitAdjPerMonth.get(m) ?? 0) + 1);
          const surcharge = new Prisma.Decimal(150000);
          const adjAt = new Date(paidAt.getTime() - 20 * 60_000);
          const adjItem = await prisma.folioItem.create({
            data: {
              hotelId: hotel.id,
              folioId: folio.id,
              entryType: 'DEBIT',
              sourceType: 'MANUAL_ADJUSTMENT',
              amount: surcharge,
              description: 'Phụ thu trả phòng muộn / sử dụng minibar bổ sung',
              createdBy: mgrActor,
              createdAt: adjAt,
            },
          });
          totalDebits = totalDebits.add(surcharge);
          billingAudits.push({
            hotelId: hotel.id,
            actorId: mgrActor,
            action: 'FOLIO_ADJUSTED',
            entityId: adjItem.id,
            reason: 'Phụ thu phát sinh theo xác nhận của khách',
            createdAt: adjAt,
          });
        }

        // Deposit (prepaid on booking)
        let paidSoFar = new Prisma.Decimal(0);
        if (hasDeposit) {
          const depositAmount = Prisma.Decimal.min(
            new Prisma.Decimal(300000),
            totalRoomAmount.div(2).toDecimalPlaces(0),
          );
          if (depositAmount.gt(0)) {
            const depMethod = resSeq % 4 === 0 ? 'CASH' : 'BANK_TRANSFER';
            const depPayment = await prisma.payment.create({
              data: {
                hotelId: hotel.id,
                folioId: folio.id,
                paymentType: 'DEPOSIT',
                paymentMethod: depMethod,
                amount: depositAmount,
                status: 'CONFIRMED',
                referenceNumber:
                  depMethod === 'BANK_TRANSFER'
                    ? `DEP-${config.code}-${String(resSeq).padStart(4, '0')}`
                    : null,
                processedBy: recCreator,
                processedAt: depositAt,
                createdAt: depositAt,
              },
            });
            paidSoFar = paidSoFar.add(depositAmount);
            billingAudits.push({
              hotelId: hotel.id,
              actorId: recCreator,
              action: 'DEPOSIT_RECORDED',
              entityId: depPayment.id,
              createdAt: depositAt,
            });
          }
        }

        // Final checkout payment settling exact net balance
        const remaining = totalDebits.sub(paidSoFar);
        let finalPaymentId: bigint | null = null;
        const finalPaymentMethod: 'CASH' | 'BANK_TRANSFER' =
          resSeq % 3 === 0 ? 'CASH' : 'BANK_TRANSFER';

        if (remaining.gt(0)) {
          const finalPay = await prisma.payment.create({
            data: {
              hotelId: hotel.id,
              folioId: folio.id,
              paymentType: 'PAYMENT',
              paymentMethod: finalPaymentMethod,
              amount: remaining,
              status: 'CONFIRMED',
              referenceNumber:
                finalPaymentMethod === 'BANK_TRANSFER'
                  ? `PAY-${config.code}-${String(resSeq).padStart(4, '0')}`
                  : null,
              processedBy: accActor,
              processedAt: paidAt,
              createdAt: paidAt,
            },
          });
          finalPaymentId = finalPay.id;
          billingAudits.push({
            hotelId: hotel.id,
            actorId: accActor,
            action: 'PAYMENT_RECORDED',
            entityId: finalPay.id,
            createdAt: paidAt,
          });
        }

        // Occasional compensated CREDIT + REFUND (2 per hotel per month, leaving closed folio balance = 0.00!)
        if (
          finalPaymentId &&
          remaining.gte(200000) &&
          (refundsPerMonth.get(m) ?? 0) < 2 &&
          resSeq % 13 === 5
        ) {
          refundsPerMonth.set(m, (refundsPerMonth.get(m) ?? 0) + 1);
          const refundAmt = new Prisma.Decimal(100000);
          const refundAt = new Date(paidAt.getTime() + 5 * 60_000);
          const creditItem = await prisma.folioItem.create({
            data: {
              hotelId: hotel.id,
              folioId: folio.id,
              entryType: 'CREDIT',
              sourceType: 'MANUAL_ADJUSTMENT',
              amount: refundAmt,
              description: 'Giảm trừ ưu đãi khách hàng thân thiết / bồi hoàn dịch vụ',
              createdBy: mgrActor,
              createdAt: refundAt,
            },
          });
          const refundPay = await prisma.payment.create({
            data: {
              hotelId: hotel.id,
              folioId: folio.id,
              paymentType: 'REFUND',
              paymentMethod: finalPaymentMethod,
              amount: refundAmt,
              status: 'CONFIRMED',
              referenceNumber:
                finalPaymentMethod === 'BANK_TRANSFER'
                  ? `REF-${config.code}-${String(resSeq).padStart(4, '0')}`
                  : null,
              originalPaymentId: finalPaymentId,
              reason: 'Hoàn trả phần giảm trừ sau đối soát hóa đơn.',
              processedBy: mgrActor,
              processedAt: refundAt,
              createdAt: refundAt,
            },
          });
          billingAudits.push(
            { hotelId: hotel.id, actorId: mgrActor, action: 'FOLIO_ADJUSTED', entityId: creditItem.id, reason: 'Áp dụng ưu đãi giảm trừ hóa đơn.', createdAt: refundAt },
            { hotelId: hotel.id, actorId: mgrActor, action: 'REFUND_RECORDED', entityId: refundPay.id, reason: 'Hoàn trả phần giảm trừ sau đối soát hóa đơn.', createdAt: refundAt },
          );
        }

        billingAudits.push({
          hotelId: hotel.id,
          actorId: accActor,
          action: 'FOLIO_CLOSED',
          entityId: folio.id,
          createdAt: checkoutAt,
        });
        await prisma.billingAuditLog.createMany({ data: billingAudits });
      }
    }

    // 8. Historical CANCELLED & NO_SHOW Reservations in Oct, Nov, Dec (strictly past, settled!)
    const terminalPlans: {
      status: 'CANCELLED' | 'NO_SHOW';
      checkIn: string;
      nights: number;
      withDeposit: boolean;
      reason: string;
    }[] = [
      // October
      { status: 'CANCELLED', checkIn: '2026-10-08', nights: 2, withDeposit: true, reason: 'Khách thay đổi lịch công tác, báo hủy trước 48 giờ.' },
      { status: 'CANCELLED', checkIn: '2026-10-19', nights: 1, withDeposit: false, reason: 'Khách đặt trùng lịch và chủ động yêu cầu hủy.' },
      { status: 'NO_SHOW', checkIn: '2026-10-25', nights: 2, withDeposit: true, reason: 'Khách không đến nhận phòng và không liên hệ xác nhận lại.' },
      // November
      { status: 'CANCELLED', checkIn: '2026-11-09', nights: 2, withDeposit: true, reason: 'Khách dời chuyến bay sang tuần kế tiếp.' },
      { status: 'CANCELLED', checkIn: '2026-11-21', nights: 2, withDeposit: false, reason: 'Khách hủy đơn do thay đổi kế hoạch cá nhân.' },
      { status: 'NO_SHOW', checkIn: '2026-11-27', nights: 1, withDeposit: false, reason: 'Quá giờ giữ phòng, khách không đến nhận phòng.' },
      // December (1-15)
      { status: 'CANCELLED', checkIn: '2026-12-06', nights: 2, withDeposit: true, reason: 'Khách báo hủy sớm do thay đổi lịch hội nghị.' },
      { status: 'NO_SHOW', checkIn: '2026-12-12', nights: 1, withDeposit: true, reason: 'Khách không đến nhận phòng trong ngày dự kiến.' },
    ];

    const rtList = [...roomTypeByCode.values()];
    for (const [tIdx, tp] of terminalPlans.entries()) {
      resSeq++;
      if (tp.status === 'CANCELLED') cancelledCount++;
      else noShowCount++;

      const rt = rtList[(tIdx + hotelIndex) % rtList.length]!;
      const endsOn = dayOffset(tp.checkIn, tp.nights);
      const bookedDay = clampDateMin(dayOffset(tp.checkIn, -4), HISTORICAL_WINDOW.startDate);
      const createdAt = atVn(bookedDay, '10:30:00');
      const cancelledAt =
        tp.status === 'CANCELLED'
          ? atVn(clampDateMin(dayOffset(tp.checkIn, -2), bookedDay), '15:00:00')
          : atVn(tp.checkIn, '22:00:00');
      const guestId = guestIds[(tIdx * 5 + 1) % guestIds.length]!;
      const recActor = receptionistIds[tIdx % receptionistIds.length]!;
      const mgrActor = managerIds[tIdx % managerIds.length]!;
      const totalAmount = rt.rate.mul(tp.nights);

      const reservation = await prisma.reservation.create({
        data: {
          hotelId: hotel.id,
          confirmationCode: deterministicCode(`${HISTORICAL_SEED_VERSION}:${config.code}:T:${tIdx}`),
          bookerGuestId: guestId,
          checkInDate: asDate(tp.checkIn),
          checkOutDate: asDate(endsOn),
          status: tp.status,
          bookingSource: BOOKING_SOURCES[(tIdx + 2) % BOOKING_SOURCES.length]!,
          totalAmount,
          currency: 'VND',
          notes: tp.status === 'CANCELLED' ? 'Đơn đặt phòng đã hủy.' : 'Đơn đặt phòng không đến nhận phòng.',
          cancellationReason: tp.reason,
          cancelledAt,
          cancelledBy: recActor,
          createdBy: recActor,
          createdAt,
          updatedAt: cancelledAt,
        },
      });
      const rr = await prisma.reservationRoom.create({
        data: {
          hotelId: hotel.id,
          reservationId: reservation.id,
          roomTypeId: rt.id,
          roomId: null,
          adults: 2,
          children: 0,
          createdAt,
          updatedAt: cancelledAt,
        },
      });
      for (let n = 0; n < tp.nights; n++) {
        await prisma.reservationRoomNight.create({
          data: {
            reservationRoomId: rr.id,
            stayDate: asDate(dayOffset(tp.checkIn, n)),
            nightlyRate: rt.rate,
            activeSlot: 1,
            createdAt,
          },
        });
      }

      if (tp.withDeposit) {
        const depositAt = new Date(createdAt.getTime() + 10 * 60_000);
        const settleAt = new Date(cancelledAt.getTime() + 15 * 60_000);
        const depositAmount = new Prisma.Decimal(200000);
        const folio = await prisma.folio.create({
          data: {
            hotelId: hotel.id,
            reservationId: reservation.id,
            currency: 'VND',
            status: 'CLOSED',
            openedAt: depositAt,
            closedAt: settleAt,
            createdAt: depositAt,
            updatedAt: settleAt,
          },
        });
        const deposit = await prisma.payment.create({
          data: {
            hotelId: hotel.id,
            folioId: folio.id,
            paymentType: 'DEPOSIT',
            paymentMethod: 'BANK_TRANSFER',
            amount: depositAmount,
            status: 'CONFIRMED',
            referenceNumber: `TDEP-${config.code}-${String(tIdx + 1).padStart(2, '0')}`,
            processedBy: recActor,
            processedAt: depositAt,
            createdAt: depositAt,
          },
        });
        const audits: Prisma.BillingAuditLogCreateManyInput[] = [
          { hotelId: hotel.id, actorId: recActor, action: 'FOLIO_OPENED', entityId: folio.id, createdAt: depositAt },
          { hotelId: hotel.id, actorId: recActor, action: 'DEPOSIT_RECORDED', entityId: deposit.id, createdAt: depositAt },
        ];
        if (tp.status === 'CANCELLED') {
          // Refund deposit cleanly upon timely cancellation -> balance 0.00
          const refund = await prisma.payment.create({
            data: {
              hotelId: hotel.id,
              folioId: folio.id,
              paymentType: 'REFUND',
              paymentMethod: 'BANK_TRANSFER',
              amount: depositAmount,
              status: 'CONFIRMED',
              referenceNumber: `TREF-${config.code}-${String(tIdx + 1).padStart(2, '0')}`,
              originalPaymentId: deposit.id,
              reason: 'Hoàn cọc do khách hủy phòng đúng thời hạn quy định.',
              processedBy: mgrActor,
              processedAt: settleAt,
              createdAt: settleAt,
            },
          });
          audits.push(
            { hotelId: hotel.id, actorId: mgrActor, action: 'REFUND_RECORDED', entityId: refund.id, reason: 'Hoàn cọc do khách hủy phòng đúng hạn.', createdAt: settleAt },
            { hotelId: hotel.id, actorId: mgrActor, action: 'TERMINAL_FOLIO_SETTLED', entityId: folio.id, reason: 'Hoàn cọc và quyết toán đơn hủy.', createdAt: settleAt },
            { hotelId: hotel.id, actorId: mgrActor, action: 'FOLIO_CLOSED', entityId: folio.id, createdAt: settleAt },
          );
        } else {
          // NO_SHOW: charge cancellation/no-show fee equal to deposit -> balance 0.00
          const fee = await prisma.folioItem.create({
            data: {
              hotelId: hotel.id,
              folioId: folio.id,
              entryType: 'DEBIT',
              sourceType: 'MANUAL_ADJUSTMENT',
              amount: depositAmount,
              description: 'Phí không đến nhận phòng (khấu trừ tiền cọc)',
              createdBy: mgrActor,
              createdAt: settleAt,
            },
          });
          audits.push(
            { hotelId: hotel.id, actorId: mgrActor, action: 'FOLIO_ADJUSTED', entityId: fee.id, reason: 'Ghi nhận phí không đến nhận phòng.', createdAt: settleAt },
            { hotelId: hotel.id, actorId: mgrActor, action: 'TERMINAL_FOLIO_SETTLED', entityId: folio.id, reason: 'Quyết toán phí không đến nhận phòng.', createdAt: settleAt },
            { hotelId: hotel.id, actorId: mgrActor, action: 'FOLIO_CLOSED', entityId: folio.id, createdAt: settleAt },
          );
        }
        await prisma.billingAuditLog.createMany({ data: audits });
      }
    }

    // 9. Chronological Inventory & Procurement Timeline across Oct, Nov, Dec 1-15
    progress(`Seeding ${config.code}: Q4 procurement receipts, supplier payments, stock issues, and adjustments...`);
    const scaleQty = (base: number, min = 2) => new Prisma.Decimal(Math.max(min, Math.round(base * sizeFactor)));
    const scaleMl = (baseMl: number) => new Prisma.Decimal(Math.max(2000, Math.round((baseMl * sizeFactor) / 500) * 500));

    const openingAmenityLines = [
      { itemCode: 'ITEM_2', quantity: scaleQty(180, 60) },
      { itemCode: 'ITEM_3', quantity: scaleQty(180, 60) },
      ...housekeepingCatalog
        .filter((item) => item.category === 'AMENITY')
        .map((item) => ({ itemCode: item.code, quantity: scaleQty(Math.round(item.initialQuantity * 0.6), 20) })),
      ...extraInventoryItems
        .filter((item) => item.category === 'MINIBAR')
        .map((item) => ({ itemCode: item.code, quantity: scaleQty(Math.round(item.initialQuantity * 0.6), 30) })),
    ].map((line) => ({ ...line, unitPrice: itemByCode.get(line.itemCode)!.unitPrice }));

    const openingLinenLines = [
      { itemCode: 'ITEM_1', quantity: scaleQty(56, 24) },
      ...housekeepingCatalog
        .filter((item) => item.category === 'LINEN')
        .map((item) => ({ itemCode: item.code, quantity: scaleQty(Math.round(item.initialQuantity * 0.55), 8) })),
    ].map((line) => ({ ...line, unitPrice: itemByCode.get(line.itemCode)!.unitPrice }));

    const openingCleaningLines = [
      { itemCode: 'ITEM_4', quantity: scaleMl(16000) },
      { itemCode: 'ITEM_5', quantity: scaleMl(12000) },
      { itemCode: 'ITEM_6', quantity: scaleMl(3000) },
      ...housekeepingCatalog
        .filter((item) => item.category === 'CLEANING' || item.category === 'EQUIPMENT')
        .map((item) => ({
          itemCode: item.code,
          quantity:
            item.unit === 'ml'
              ? scaleMl(Math.round(item.initialQuantity * 0.75))
              : scaleQty(Math.round(item.initialQuantity * 0.6), 1),
        })),
    ].map((line) => ({ ...line, unitPrice: itemByCode.get(line.itemCode)!.unitPrice }));

    const openingTechLines = extraInventoryItems
      .filter((item) => item.category === 'MAINTENANCE')
      .map((item) => ({
        itemCode: item.code,
        quantity: scaleQty(Math.round(item.initialQuantity * 0.7), 6),
        unitPrice: itemByCode.get(item.code)!.unitPrice,
      }));

    const restockAmenityLines = (multiplier: number) =>
      [
        { itemCode: 'ITEM_2', quantity: scaleQty(Math.round(140 * multiplier), 40) },
        { itemCode: 'ITEM_3', quantity: scaleQty(Math.round(140 * multiplier), 40) },
        { itemCode: 'AMEN_TOOTHPASTE', quantity: scaleQty(Math.round(140 * multiplier), 40) },
        { itemCode: 'AMEN_BODY_WASH', quantity: scaleQty(Math.round(140 * multiplier), 40) },
        { itemCode: 'AMEN_SHOWER_CAP', quantity: scaleQty(Math.round(120 * multiplier), 35) },
        { itemCode: 'AMEN_COMB', quantity: scaleQty(Math.round(120 * multiplier), 35) },
        { itemCode: 'AMEN_SLIPPERS', quantity: scaleQty(Math.round(120 * multiplier), 35) },
        { itemCode: 'AMEN_HAND_SOAP', quantity: scaleQty(Math.round(70 * multiplier), 20) },
        { itemCode: 'AMEN_VANITY_KIT', quantity: scaleQty(Math.round(70 * multiplier), 20) },
        { itemCode: 'AMEN_CONDITIONER', quantity: scaleQty(Math.round(70 * multiplier), 20) },
        { itemCode: 'AMEN_BODY_LOTION', quantity: scaleQty(Math.round(70 * multiplier), 20) },
        { itemCode: 'HK_TOILET_PAPER', quantity: scaleQty(Math.round(140 * multiplier), 40) },
        { itemCode: 'HK_TISSUE', quantity: scaleQty(Math.round(70 * multiplier), 20) },
        { itemCode: 'HK_LAUNDRY_BAG', quantity: scaleQty(Math.round(70 * multiplier), 20) },
        { itemCode: 'HK_SANITARY_BAG', quantity: scaleQty(Math.round(70 * multiplier), 20) },
        { itemCode: 'MB_MINERAL_WATER', quantity: scaleQty(Math.round(180 * multiplier), 50) },
        { itemCode: 'MB_SOFT_DRINK', quantity: scaleQty(Math.round(90 * multiplier), 24) },
        { itemCode: 'MB_COFFEE_SACHET', quantity: scaleQty(Math.round(200 * multiplier), 60) },
      ].map((line) => ({ ...line, unitPrice: itemByCode.get(line.itemCode)!.unitPrice }));

    const restockCleaningLines = (multiplier: number) =>
      [
        { itemCode: 'HK_TRASH_BAG', quantity: scaleQty(Math.round(320 * multiplier), 90) },
        { itemCode: 'HK_FLOOR_RTU', quantity: scaleMl(Math.round(14000 * multiplier)) },
        { itemCode: 'HK_BATH_RTU', quantity: scaleMl(Math.round(12000 * multiplier)) },
        { itemCode: 'HK_GLASS_RTU', quantity: scaleMl(Math.round(7000 * multiplier)) },
        { itemCode: 'ITEM_4', quantity: scaleMl(Math.round(8000 * multiplier)) },
        { itemCode: 'ITEM_5', quantity: scaleMl(Math.round(6000 * multiplier)) },
      ].map((line) => ({ ...line, unitPrice: itemByCode.get(line.itemCode)!.unitPrice }));

    const restockLinenLines = [
      { itemCode: 'ITEM_1', quantity: scaleQty(18, 8) },
      { itemCode: 'LINEN_FACE_TOWEL', quantity: scaleQty(20, 8) },
      { itemCode: 'LINEN_HAND_TOWEL', quantity: scaleQty(16, 6) },
      { itemCode: 'LINEN_PILLOW_CASE', quantity: scaleQty(20, 8) },
    ].map((line) => ({ ...line, unitPrice: itemByCode.get(line.itemCode)!.unitPrice }));

    const restockTechLines = [
      { itemCode: 'TECH_LED_BULB', quantity: scaleQty(20, 8) },
      { itemCode: 'TECH_BATTERY_AAA', quantity: scaleQty(24, 10) },
      { itemCode: 'TECH_SHOWER_VALVE', quantity: scaleQty(8, 4) },
    ].map((line) => ({ ...line, unitPrice: itemByCode.get(line.itemCode)!.unitPrice }));

    const timeline: TimelineEvent[] = [
      // --- OCTOBER RECEIPTS ---
      {
        at: atVn('2026-10-01', '08:00:00'),
        order: 1,
        kind: 'RECEIPT',
        receiptNumber: localPurchaseReceiptNumber('2026-10-01', 1),
        supplierCode: 'NCC_AMENITY',
        notes: 'Nhập đầu kỳ tháng 10 đồ dùng tiêu hao phòng khách và minibar.',
        lines: openingAmenityLines,
        payments: [
          {
            at: atVn('2026-10-02', '09:30:00'),
            ratio: 1,
            method: 'BANK_TRANSFER',
            reference: `NCC-${config.code}-1001-01`,
            notes: 'Thanh toán đầy đủ phiếu nhập đầu kỳ tháng 10.',
          },
        ],
      },
      {
        at: atVn('2026-10-01', '08:15:00'),
        order: 2,
        kind: 'RECEIPT',
        receiptNumber: localPurchaseReceiptNumber('2026-10-01', 2),
        supplierCode: 'NCC_LINEN',
        notes: 'Nhập đầu kỳ tháng 10 đồ vải buồng phòng.',
        lines: openingLinenLines,
        payments: [
          {
            at: atVn('2026-10-03', '10:00:00'),
            ratio: 1,
            method: 'BANK_TRANSFER',
            reference: `NCC-${config.code}-1001-02`,
            notes: 'Thanh toán chuyển khoản nhà cung cấp đồ vải.',
          },
        ],
      },
      {
        at: atVn('2026-10-01', '08:30:00'),
        order: 3,
        kind: 'RECEIPT',
        receiptNumber: localPurchaseReceiptNumber('2026-10-01', 3),
        supplierCode: 'NCC_CLEANING',
        notes: 'Nhập đầu kỳ tháng 10 hóa chất vệ sinh và dụng cụ buồng phòng.',
        lines: openingCleaningLines,
        payments: [
          {
            at: atVn('2026-10-04', '14:00:00'),
            ratio: 1,
            method: 'BANK_TRANSFER',
            reference: `NCC-${config.code}-1001-03`,
            notes: 'Thanh toán nhà cung cấp vật tư vệ sinh.',
          },
        ],
      },
      {
        at: atVn('2026-10-02', '08:30:00'),
        order: 4,
        kind: 'RECEIPT',
        receiptNumber: localPurchaseReceiptNumber('2026-10-02', 1),
        supplierCode: 'NCC_TECH',
        notes: 'Nhập vật tư kỹ thuật dự phòng tháng 10.',
        lines: openingTechLines,
        payments: [
          {
            at: atVn('2026-10-05', '11:00:00'),
            ratio: 1,
            method: 'CASH',
            notes: 'Thanh toán tiền mặt phiếu vật tư kỹ thuật.',
          },
        ],
      },
      {
        at: atVn('2026-10-18', '08:30:00'),
        order: 5,
        kind: 'RECEIPT',
        receiptNumber: localPurchaseReceiptNumber('2026-10-18', 1),
        supplierCode: 'NCC_AMENITY',
        notes: 'Nhập bổ sung đồ dùng phòng và nước uống giữa tháng 10.',
        lines: restockAmenityLines(0.9),
        payments: [
          {
            at: atVn('2026-10-19', '10:00:00'),
            ratio: 0.6,
            method: 'BANK_TRANSFER',
            reference: `NCC-${config.code}-1018-P1`,
            notes: 'Thanh toán đợt 1 (60%).',
          },
          {
            at: atVn('2026-10-26', '15:00:00'),
            ratio: 0.4,
            method: 'CASH',
            notes: 'Thanh toán tất toán đợt 2 (40%).',
          },
        ],
      },

      // --- NOVEMBER RECEIPTS ---
      {
        at: atVn('2026-11-04', '08:30:00'),
        order: 1,
        kind: 'RECEIPT',
        receiptNumber: localPurchaseReceiptNumber('2026-11-04', 1),
        supplierCode: 'NCC_AMENITY',
        notes: 'Nhập định kỳ tháng 11 đồ dùng phòng và đồ uống minibar.',
        lines: restockAmenityLines(1.1),
        payments: [
          {
            at: atVn('2026-11-05', '10:30:00'),
            ratio: 1,
            method: 'BANK_TRANSFER',
            reference: `NCC-${config.code}-1104-01`,
            notes: 'Thanh toán đầy đủ hóa đơn nhập tháng 11.',
          },
        ],
      },
      {
        at: atVn('2026-11-12', '08:30:00'),
        order: 1,
        kind: 'RECEIPT',
        receiptNumber: localPurchaseReceiptNumber('2026-11-12', 1),
        supplierCode: 'NCC_CLEANING',
        notes: 'Nhập bổ sung dung dịch vệ sinh sẵn dùng và túi rác tháng 11.',
        lines: restockCleaningLines(1.1),
        payments: [
          {
            at: atVn('2026-11-13', '09:30:00'),
            ratio: 0.7,
            method: 'BANK_TRANSFER',
            reference: `NCC-${config.code}-1112-ERR`,
            notes: 'Thanh toán chuyển khoản đợt 1 (ghi nhầm tỷ lệ).',
            reversedAt: atVn('2026-11-13', '14:00:00'),
            reversalReason: 'Ghi nhầm số tiền chuyển khoản đợt 1, đảo bút toán để lập đúng chứng từ.',
          },
          {
            at: atVn('2026-11-14', '10:00:00'),
            ratio: 1,
            method: 'BANK_TRANSFER',
            reference: `NCC-${config.code}-1112-OK`,
            notes: 'Thanh toán đủ sau khi đảo bút toán ghi nhầm.',
          },
        ],
      },
      {
        at: atVn('2026-11-22', '08:30:00'),
        order: 1,
        kind: 'RECEIPT',
        receiptNumber: localPurchaseReceiptNumber('2026-11-22', 1),
        supplierCode: 'NCC_LINEN',
        notes: 'Nhập thay thế định kỳ khăn bông và vỏ gối cuối tháng 11.',
        lines: restockLinenLines,
        payments: [
          {
            at: atVn('2026-11-24', '11:00:00'),
            ratio: 0.6,
            method: 'BANK_TRANSFER',
            reference: `NCC-${config.code}-1122-P1`,
            notes: 'Thanh toán đợt 1 (60%) lô đồ vải tháng 11.',
          },
          {
            at: atVn('2026-12-02', '10:00:00'),
            ratio: 0.4,
            method: 'BANK_TRANSFER',
            reference: `NCC-${config.code}-1122-P2`,
            notes: 'Tất toán 40% còn lại của lô đồ vải tháng 11.',
          },
        ],
      },

      // --- DECEMBER (1-15) RECEIPTS ---
      {
        at: atVn('2026-12-03', '08:30:00'),
        order: 1,
        kind: 'RECEIPT',
        receiptNumber: localPurchaseReceiptNumber('2026-12-03', 1),
        supplierCode: 'NCC_AMENITY',
        notes: 'Nhập đồ dùng phòng và minibar phục vụ cao điểm tháng 12.',
        lines: restockAmenityLines(1.0),
        payments: [
          {
            at: atVn('2026-12-05', '10:15:00'),
            ratio: 0.7,
            method: 'BANK_TRANSFER',
            reference: `NCC-${config.code}-1203-P1`,
            notes: 'Thanh toán trước 70%, 30% đối chiếu cuối tháng.',
          },
        ],
      },
      {
        at: atVn('2026-12-08', '08:30:00'),
        order: 1,
        kind: 'RECEIPT',
        receiptNumber: localPurchaseReceiptNumber('2026-12-08', 1),
        supplierCode: 'NCC_TECH',
        notes: 'Nhập vật tư bảo trì điện nước tháng 12.',
        lines: restockTechLines,
        payments: [
          {
            at: atVn('2026-12-09', '15:00:00'),
            ratio: 1,
            method: 'CASH',
            notes: 'Thanh toán tiền mặt hóa đơn vật tư kỹ thuật tháng 12.',
          },
        ],
      },
      {
        at: atVn('2026-12-12', '08:30:00'),
        order: 1,
        kind: 'RECEIPT',
        receiptNumber: localPurchaseReceiptNumber('2026-12-12', 1),
        supplierCode: 'NCC_CLEANING',
        notes: 'Nhập bổ sung vật tư vệ sinh giữa tháng 12 (chờ đối soát thanh toán cuối kỳ).',
        lines: restockCleaningLines(0.85),
        payments: [], // Unpaid recent invoice -> realistic open supplier payable!
      },

      // --- DEPARTMENT STOCK ISSUES ACROSS OCT, NOV, DEC ---
      {
        at: atVn('2026-10-12', '10:00:00'),
        order: 20,
        kind: 'DEPT_ISSUE',
        issueNumber: 'XK-20261012-01',
        department: 'FRONT_OFFICE',
        purpose: 'Xuất nước uống và cà phê phục vụ khu vực sảnh lễ tân tháng 10.',
        notes: 'Cấp phát định kỳ quầy lễ tân.',
        actorId: managerId,
        lines: [
          { itemCode: 'MB_MINERAL_WATER', quantity: scaleQty(36, 12) },
          { itemCode: 'MB_COFFEE_SACHET', quantity: scaleQty(40, 15) },
        ],
      },
      {
        at: atVn('2026-10-21', '10:00:00'),
        order: 20,
        kind: 'DEPT_ISSUE',
        issueNumber: 'XK-20261021-01',
        department: 'MAINTENANCE',
        purpose: 'Xuất vật tư bảo trì phòng trong tháng 10.',
        notes: 'Phục vụ các phiếu bảo trì kỹ thuật tháng 10.',
        actorId: managerId,
        lines: [
          { itemCode: 'TECH_LED_BULB', quantity: scaleQty(6, 2) },
          { itemCode: 'TECH_BATTERY_AAA', quantity: scaleQty(8, 3) },
          { itemCode: 'TECH_SHOWER_VALVE', quantity: new Prisma.Decimal(2) },
        ],
      },
      {
        at: atVn('2026-11-10', '10:00:00'),
        order: 20,
        kind: 'DEPT_ISSUE',
        issueNumber: 'XK-20261110-01',
        department: 'FRONT_OFFICE',
        purpose: 'Xuất nước khoáng và đồ uống phục vụ lễ tân tháng 11.',
        notes: 'Cấp phát định kỳ tháng 11.',
        actorId: managerId,
        lines: [
          { itemCode: 'MB_MINERAL_WATER', quantity: scaleQty(42, 14) },
          { itemCode: 'MB_SOFT_DRINK', quantity: scaleQty(24, 8) },
          { itemCode: 'MB_COFFEE_SACHET', quantity: scaleQty(48, 18) },
        ],
      },
      {
        at: atVn('2026-11-20', '10:00:00'),
        order: 20,
        kind: 'DEPT_ISSUE',
        issueNumber: 'XK-20261120-01',
        department: 'MAINTENANCE',
        purpose: 'Xuất vật tư thay thế cho công tác bảo trì tháng 11.',
        notes: 'Thay bóng đèn, pin khóa từ và phụ kiện phòng tắm.',
        actorId: managerId,
        lines: [
          { itemCode: 'TECH_LED_BULB', quantity: scaleQty(8, 3) },
          { itemCode: 'TECH_BATTERY_AAA', quantity: scaleQty(10, 4) },
          { itemCode: 'TECH_SHOWER_VALVE', quantity: new Prisma.Decimal(2) },
        ],
      },
      {
        at: atVn('2026-12-06', '10:00:00'),
        order: 20,
        kind: 'DEPT_ISSUE',
        issueNumber: 'XK-20261206-01',
        department: 'FRONT_OFFICE',
        purpose: 'Xuất đồ uống chào đón khách cao điểm đầu tháng 12.',
        notes: 'Cấp phát quầy lễ tân đầu tháng 12.',
        actorId: managerId,
        lines: [
          { itemCode: 'MB_MINERAL_WATER', quantity: scaleQty(30, 10) },
          { itemCode: 'MB_SOFT_DRINK', quantity: scaleQty(18, 6) },
        ],
      },
      {
        at: atVn('2026-12-11', '10:00:00'),
        order: 20,
        kind: 'DEPT_ISSUE',
        issueNumber: 'XK-20261211-01',
        department: 'MAINTENANCE',
        purpose: 'Xuất vật tư kỹ thuật bảo trì phòng nửa đầu tháng 12.',
        notes: 'Thay phụ kiện điện nước theo phiếu bảo trì tháng 12.',
        actorId: managerId,
        lines: [
          { itemCode: 'TECH_LED_BULB', quantity: scaleQty(6, 2) },
          { itemCode: 'TECH_BATTERY_AAA', quantity: scaleQty(6, 2) },
          { itemCode: 'TECH_SHOWER_VALVE', quantity: new Prisma.Decimal(2) },
        ],
      },

      // --- MONTH-END STOCK ADJUSTMENTS ---
      {
        at: atVn('2026-10-31', '17:00:00'),
        order: 30,
        kind: 'ADJUSTMENT',
        adjustmentNumber: 'KK-20261031-01',
        itemCode: 'ITEM_1',
        delta: new Prisma.Decimal(-2),
        reason: 'Kiểm kê cuối tháng 10: loại bỏ 2 khăn tắm cũ sờn mép.',
        actorId: adminId,
      },
      {
        at: atVn('2026-11-30', '17:00:00'),
        order: 30,
        kind: 'ADJUSTMENT',
        adjustmentNumber: 'KK-20261130-01',
        itemCode: 'ITEM_1',
        delta: new Prisma.Decimal(-1),
        reason: 'Kiểm kê cuối tháng 11: hao hụt 1 khăn tắm trong quá trình giặt là.',
        actorId: adminId,
      },
      {
        at: atVn('2026-12-14', '17:00:00'),
        order: 30,
        kind: 'ADJUSTMENT',
        adjustmentNumber: 'KK-20261214-01',
        itemCode: 'AMEN_SHAVING_KIT',
        delta: new Prisma.Decimal(-1),
        reason: 'Kiểm kê định kỳ giữa tháng 12: chênh lệch 1 bộ dao cạo râu mẫu.',
        actorId: adminId,
      },
    ];

    for (const hkMat of plannedHkMaterials) {
      timeline.push({
        at: hkMat.at,
        order: 25,
        kind: 'HK_ISSUE',
        data: hkMat,
      });
    }

    // Sort strictly chronologically so InventoryMovement IDs follow exact time order!
    timeline.sort((a, b) => a.at.getTime() - b.at.getTime() || a.order - b.order);

    const runningStock = new Map<bigint, Prisma.Decimal>();
    for (const item of allItemsList) runningStock.set(item.id, new Prisma.Decimal(0));

    let hkIssueSeq = 0;

    for (const event of timeline) {
      if (event.kind === 'RECEIPT') {
        const totalAmount = event.lines.reduce(
          (sum, line) => sum.add(line.quantity.mul(line.unitPrice).toDecimalPlaces(2)),
          new Prisma.Decimal(0),
        );
        const receipt = await prisma.stockReceipt.create({
          data: {
            hotelId: hotel.id,
            supplierId: supplierByCode.get(event.supplierCode)!,
            receiptNumber: event.receiptNumber,
            receiptDate: event.at,
            totalAmount,
            paymentTracking: 'TRACKED',
            notes: event.notes,
            createdBy: adminId,
            createdAt: event.at,
            updatedAt: event.at,
          },
        });
        const receiptItemsData: Prisma.StockReceiptItemCreateManyInput[] = [];
        const movementsData: Prisma.InventoryMovementCreateManyInput[] = [];
        for (const line of event.lines) {
          const item = itemByCode.get(line.itemCode)!;
          const lineTotal = line.quantity.mul(line.unitPrice).toDecimalPlaces(2);
          receiptItemsData.push({
            hotelId: hotel.id,
            receiptId: receipt.id,
            itemId: item.id,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            lineTotal,
            createdAt: event.at,
          });
          const prev = runningStock.get(item.id)!;
          const next = prev.add(line.quantity);
          runningStock.set(item.id, next);
          movementsData.push({
            hotelId: hotel.id,
            itemId: item.id,
            type: 'RECEIPT',
            quantity: line.quantity,
            previousStock: prev,
            currentStock: next,
            referenceType: 'STOCK_RECEIPT',
            referenceId: receipt.id,
            referenceNumber: receipt.receiptNumber,
            notes: `Stock Receipt ${receipt.receiptNumber}`,
            createdBy: adminId,
            createdAt: event.at,
          });
        }
        await prisma.stockReceiptItem.createMany({ data: receiptItemsData });
        await prisma.inventoryMovement.createMany({ data: movementsData });

        // Supplier payments (and optional reversal)
        let activePaid = new Prisma.Decimal(0);
        for (const [pIdx, pDef] of event.payments.entries()) {
          const remaining = totalAmount.sub(activePaid);
          const rawAmount =
            pDef.ratio === 1 && !pDef.reversedAt
              ? remaining
              : totalAmount.mul(pDef.ratio).toDecimalPlaces(2);
          const payAmount = Prisma.Decimal.min(rawAmount, remaining);
          if (payAmount.lte(0)) continue;
          const reqKey = deterministicUuid(`sp:${config.code}:${event.receiptNumber}:${pIdx}`);
          const reqHash = createHash('sha256')
            .update(`${receipt.id}:${payAmount.toFixed(2)}:${pDef.method}:${pDef.at.toISOString()}`)
            .digest('hex');
          const sp = await prisma.supplierPayment.create({
            data: {
              hotelId: hotel.id,
              receiptId: receipt.id,
              actorId: accountantId,
              requestKey: reqKey,
              requestHash: reqHash,
              amount: payAmount,
              paymentMethod: pDef.method,
              paidAt: pDef.at,
              referenceNumber: pDef.reference ?? null,
              notes: pDef.notes ?? null,
              createdAt: pDef.at,
            },
          });
          if (pDef.reversedAt && pDef.reversalReason) {
            await prisma.supplierPaymentReversal.create({
              data: {
                hotelId: hotel.id,
                paymentId: sp.id,
                actorId: managerId,
                reason: pDef.reversalReason,
                reversedAt: pDef.reversedAt,
              },
            });
          } else {
            activePaid = activePaid.add(payAmount);
          }
        }
      } else if (event.kind === 'DEPT_ISSUE') {
        const usableLines = event.lines
          .map((line) => {
            const item = itemByCode.get(line.itemCode)!;
            const avail = runningStock.get(item.id)!;
            const qty = Prisma.Decimal.min(line.quantity, avail);
            return { item, qty };
          })
          .filter((x) => x.qty.gt(0));
        if (!usableLines.length) continue;

        const issue = await prisma.stockIssue.create({
          data: {
            hotelId: hotel.id,
            issueNumber: event.issueNumber,
            issueDate: event.at,
            department: event.department,
            purpose: event.purpose,
            notes: event.notes,
            createdBy: event.actorId,
            createdAt: event.at,
            updatedAt: event.at,
          },
        });
        const issueItemsData: Prisma.StockIssueItemCreateManyInput[] = [];
        const movementsData: Prisma.InventoryMovementCreateManyInput[] = [];
        for (const { item, qty } of usableLines) {
          issueItemsData.push({
            hotelId: hotel.id,
            issueId: issue.id,
            itemId: item.id,
            quantity: qty,
            createdAt: event.at,
          });
          const prev = runningStock.get(item.id)!;
          const next = prev.sub(qty);
          runningStock.set(item.id, next);
          movementsData.push({
            hotelId: hotel.id,
            itemId: item.id,
            type: 'ISSUE',
            quantity: qty.neg(),
            previousStock: prev,
            currentStock: next,
            referenceType: 'STOCK_ISSUE',
            referenceId: issue.id,
            referenceNumber: issue.issueNumber,
            notes: `Stock Issue ${issue.issueNumber} (${event.department})`,
            createdBy: event.actorId,
            createdAt: event.at,
          });
        }
        await prisma.stockIssueItem.createMany({ data: issueItemsData });
        await prisma.inventoryMovement.createMany({ data: movementsData });
      } else if (event.kind === 'HK_ISSUE') {
        const d = event.data;
        const guestCount = d.adults + d.children;
        // Take a realistic subset of preset items (amenities + floor/bath liquids) that have enough stock
        const chosen: { item: ItemRec; qty: Prisma.Decimal }[] = [];
        for (const p of d.presetLines) {
          const item = itemById.get(p.itemId)!;
          const desired =
            p.usageBasis === 'PER_GUEST'
              ? p.quantity.mul(guestCount).toDecimalPlaces(2)
              : p.quantity.toDecimalPlaces(2);
          const avail = runningStock.get(item.id)!;
          if (avail.gte(desired) && desired.gt(0)) {
            chosen.push({ item, qty: desired });
          }
        }
        if (!chosen.length) continue;

        hkIssueSeq++;
        const workToken = deterministicUuid(`hkmc:${d.seqKey}`);
        const reqHash = createHash('sha256')
          .update(`${d.taskId}:${chosen.map((c) => `${c.item.code}:${c.qty.toFixed(2)}`).join(',')}`)
          .digest('hex');

        const completion = await prisma.housekeepingMaterialCompletion.create({
          data: {
            hotelId: hotel.id,
            taskId: d.taskId,
            actorId: d.actorId,
            workToken,
            requestHash: reqHash,
            preparedAdults: d.adults,
            preparedChildren: d.children,
            createdAt: d.at,
          },
        });
        const issueNumber = `HK-${d.day.replaceAll('-', '')}-${String(hkIssueSeq).padStart(3, '0')}`;
        const issue = await prisma.stockIssue.create({
          data: {
            hotelId: hotel.id,
            issueNumber,
            issueDate: d.at,
            housekeepingCompletionId: completion.id,
            department: 'HOUSEKEEPING',
            purpose: `Xuất vật tư chuẩn bị phòng ${d.roomNumber} (${d.adults} người lớn, ${d.children} trẻ em).`,
            notes: `Tự động xuất vật tư khi hoàn tất dọn phòng ${d.roomNumber}.`,
            createdBy: d.actorId,
            createdAt: d.at,
            updatedAt: d.at,
          },
        });
        const issueItemsData: Prisma.StockIssueItemCreateManyInput[] = [];
        const movementsData: Prisma.InventoryMovementCreateManyInput[] = [];
        for (const { item, qty } of chosen) {
          issueItemsData.push({
            hotelId: hotel.id,
            issueId: issue.id,
            itemId: item.id,
            quantity: qty,
            createdAt: d.at,
          });
          const prev = runningStock.get(item.id)!;
          const next = prev.sub(qty);
          runningStock.set(item.id, next);
          movementsData.push({
            hotelId: hotel.id,
            itemId: item.id,
            type: 'ISSUE',
            quantity: qty.neg(),
            previousStock: prev,
            currentStock: next,
            referenceType: 'STOCK_ISSUE',
            referenceId: issue.id,
            referenceNumber: issueNumber,
            notes: `Hoàn tất dọn phòng ${d.roomNumber}`,
            createdBy: d.actorId,
            createdAt: d.at,
          });
        }
        await prisma.stockIssueItem.createMany({ data: issueItemsData });
        await prisma.inventoryMovement.createMany({ data: movementsData });
      } else if (event.kind === 'ADJUSTMENT') {
        const item = itemByCode.get(event.itemCode)!;
        const sysQty = runningStock.get(item.id)!;
        const actualQty = sysQty.add(event.delta);
        if (actualQty.lt(0)) continue;
        const adj = await prisma.stockAdjustment.create({
          data: {
            hotelId: hotel.id,
            adjustmentNumber: event.adjustmentNumber,
            itemId: item.id,
            systemQuantity: sysQty,
            actualQuantity: actualQty,
            difference: event.delta,
            reason: event.reason,
            createdBy: event.actorId,
            createdAt: event.at,
          },
        });
        runningStock.set(item.id, actualQty);
        await prisma.inventoryMovement.create({
          data: {
            hotelId: hotel.id,
            itemId: item.id,
            type: 'ADJUSTMENT',
            quantity: event.delta,
            previousStock: sysQty,
            currentStock: actualQty,
            referenceType: 'STOCK_ADJUSTMENT',
            referenceId: adj.id,
            referenceNumber: adj.adjustmentNumber,
            notes: event.reason,
            createdBy: event.actorId,
            createdAt: event.at,
          },
        });
      }
    }

    // Persist final computed currentStock onto every InventoryItem
    for (const item of allItemsList) {
      const finalStock = runningStock.get(item.id)!;
      await prisma.inventoryItem.update({
        where: { id: item.id },
        data: { currentStock: finalStock, updatedAt: atVn(HISTORICAL_WINDOW.endDate, '18:00:00') },
      });
    }

    allHotelManifests.push({
      id: String(hotel.id),
      code: config.code,
      name: config.name,
      dataWindow: {
        startDate: HISTORICAL_WINDOW.startDate,
        endDate: HISTORICAL_WINDOW.endDate,
      },
      adminUsername: primaryStaff.get('ADMIN')!.username,
      roleUsernames: Object.fromEntries(
        [...primaryStaff.entries()].map(([role, info]) => [role, info.username]),
      ),
      inactiveUsername: roster.find((p) => !p.isActive)!.username,
      temporaryUsername: roster.find((p) => p.isActive && p.mustChangePassword)!.username,
      retiredRoomNumber: config.retiredRoom.number,
      activeRoomCount: config.rooms,
      sellableRoomCount: sellableRooms.length,
      guestCount: guestIds.length,
      checkedOutReservations: checkedOutCount,
      cancelledReservations: cancelledCount,
      noShowReservations: noShowCount,
      roomTransfers: transferCount,
      hkMaterialCompletions: hkIssueSeq,
      bathTowelStock: runningStock.get(itemByCode.get('ITEM_1')!.id)!.toFixed(2),
    });
  }

  return {
    manifest: {
      version: HISTORICAL_SEED_VERSION,
      staffNamingVersion: 2,
      database: new URL(env.DATABASE_URL).pathname.slice(1),
      dataWindow: {
        startDate: HISTORICAL_WINDOW.startDate,
        endDate: HISTORICAL_WINDOW.endDate,
        cutoffDate: HISTORICAL_WINDOW.cutoffDate,
      },
      createdAt: new Date().toISOString(),
      platformEmail: LOCAL_PLATFORM_EMAIL,
      samplePassword: LOCAL_PASSWORD,
      initialPassword: LOCAL_INITIAL_PASSWORD,
      hotels: allHotelManifests,
    },
  };
}
