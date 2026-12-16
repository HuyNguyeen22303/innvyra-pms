import type { PrismaClient } from '../../src/generated/prisma/client.js';
import type { Env } from '../../src/config/env.js';
import { GuestCrypto } from '../../src/modules/guests/guest.crypto.js';
import { dateOnly, localDay } from '../../src/modules/hotels/subscription-calendar.js';
import { Money } from '../../src/modules/billing/billing.money.js';
import { PrismaReportRepository } from '../../src/modules/reports/report.repository.js';
import { ReportService } from '../../src/modules/reports/report.service.js';
import { SupplyWorkflow } from '../../src/modules/inventory/supply-workflow.service.js';
import { HISTORICAL_WINDOW, vietnameseRoles } from './catalog.js';
import { sqlIdentifier } from './dataset.js';

const WINDOW_START_UTC = '2026-09-30 17:00:00'; // 2026-10-01 00:00:00+07:00
const WINDOW_END_UTC = '2026-12-15 17:00:00'; // 2026-12-16 00:00:00+07:00

const sqlChecks: [string, string][] = [
  [
    'historical_seed_window',
    `SELECT
      (SELECT COUNT(*) FROM reservations WHERE check_in_date < '${HISTORICAL_WINDOW.startDate}' OR check_out_date > '${HISTORICAL_WINDOW.endDate}' OR created_at < '${WINDOW_START_UTC}' OR created_at >= '${WINDOW_END_UTC}' OR (cancelled_at IS NOT NULL AND (cancelled_at < '${WINDOW_START_UTC}' OR cancelled_at >= '${WINDOW_END_UTC}')))
    + (SELECT COUNT(*) FROM reservation_room_nights WHERE stay_date < '${HISTORICAL_WINDOW.startDate}' OR stay_date >= '${HISTORICAL_WINDOW.endDate}')
    + (SELECT COUNT(*) FROM stays WHERE actual_checkin_at < '${WINDOW_START_UTC}' OR actual_checkin_at >= '${WINDOW_END_UTC}' OR actual_checkout_at IS NULL OR actual_checkout_at >= '${WINDOW_END_UTC}')
    + (SELECT COUNT(*) FROM room_transfers WHERE transferred_at < '${WINDOW_START_UTC}' OR transferred_at >= '${WINDOW_END_UTC}')
    + (SELECT COUNT(*) FROM service_orders WHERE created_at < '${WINDOW_START_UTC}' OR created_at >= '${WINDOW_END_UTC}' OR (completed_at IS NOT NULL AND completed_at >= '${WINDOW_END_UTC}'))
    + (SELECT COUNT(*) FROM folios WHERE opened_at < '${WINDOW_START_UTC}' OR opened_at >= '${WINDOW_END_UTC}' OR (closed_at IS NOT NULL AND closed_at >= '${WINDOW_END_UTC}'))
    + (SELECT COUNT(*) FROM folio_items WHERE created_at < '${WINDOW_START_UTC}' OR created_at >= '${WINDOW_END_UTC}')
    + (SELECT COUNT(*) FROM payments WHERE processed_at < '${WINDOW_START_UTC}' OR processed_at >= '${WINDOW_END_UTC}')
    + (SELECT COUNT(*) FROM housekeeping_tasks WHERE created_at < '${WINDOW_START_UTC}' OR created_at >= '${WINDOW_END_UTC}' OR (inspected_at IS NOT NULL AND inspected_at >= '${WINDOW_END_UTC}'))
    + (SELECT COUNT(*) FROM housekeeping_material_completions WHERE created_at < '${WINDOW_START_UTC}' OR created_at >= '${WINDOW_END_UTC}')
    + (SELECT COUNT(*) FROM maintenance_tickets WHERE reported_at < '${WINDOW_START_UTC}' OR reported_at >= '${WINDOW_END_UTC}' OR (closed_at IS NOT NULL AND closed_at >= '${WINDOW_END_UTC}'))
    + (SELECT COUNT(*) FROM maintenance_blocks WHERE start_date < '${HISTORICAL_WINDOW.startDate}' OR end_date > '${HISTORICAL_WINDOW.endDate}' OR created_at >= '${WINDOW_END_UTC}' OR (released_at IS NOT NULL AND released_at >= '${WINDOW_END_UTC}'))
    + (SELECT COUNT(*) FROM stock_receipts WHERE receipt_date < '${WINDOW_START_UTC}' OR receipt_date >= '${WINDOW_END_UTC}')
    + (SELECT COUNT(*) FROM stock_issues WHERE issue_date < '${WINDOW_START_UTC}' OR issue_date >= '${WINDOW_END_UTC}')
    + (SELECT COUNT(*) FROM stock_adjustments WHERE created_at < '${WINDOW_START_UTC}' OR created_at >= '${WINDOW_END_UTC}')
    + (SELECT COUNT(*) FROM inventory_movements WHERE created_at < '${WINDOW_START_UTC}' OR created_at >= '${WINDOW_END_UTC}')
    + (SELECT COUNT(*) FROM supplier_payments WHERE paid_at < '${WINDOW_START_UTC}' OR paid_at >= '${WINDOW_END_UTC}')
    + (SELECT COUNT(*) FROM supplier_payment_reversals WHERE reversed_at < '${WINDOW_START_UTC}' OR reversed_at >= '${WINDOW_END_UTC}')
    + (SELECT COUNT(*) FROM operations_audit_logs WHERE created_at < '${WINDOW_START_UTC}' OR created_at >= '${WINDOW_END_UTC}')
    + (SELECT COUNT(*) FROM billing_audit_logs WHERE action <> 'SERVICE_CREATED' AND (created_at < '${WINDOW_START_UTC}' OR created_at >= '${WINDOW_END_UTC}'))
    AS n`,
  ],
  [
    'master_data_before_oct',
    `SELECT
      (SELECT COUNT(*) FROM rooms WHERE created_at >= '${WINDOW_START_UTC}')
    + (SELECT COUNT(*) FROM room_types WHERE created_at >= '${WINDOW_START_UTC}')
    + (SELECT COUNT(*) FROM staff_users WHERE created_at >= '${WINDOW_START_UTC}')
    + (SELECT COUNT(*) FROM guests WHERE created_at >= '${WINDOW_START_UTC}')
    + (SELECT COUNT(*) FROM services WHERE created_at >= '${WINDOW_START_UTC}')
    + (SELECT COUNT(*) FROM inventory_items WHERE created_at >= '${WINDOW_START_UTC}')
    AS n`,
  ],
  [
    'qr_receipt_links',
    `SELECT COUNT(*) n FROM payment_requests q LEFT JOIN payments p ON p.hotel_id=q.hotel_id AND p.folio_id=q.folio_id AND p.id=q.payment_id LEFT JOIN folios f ON f.hotel_id=q.hotel_id AND f.id=q.folio_id WHERE q.payment_type='REFUND' OR q.amount<=0 OR (q.status='CONFIRMED' AND (p.id IS NULL OR p.status<>'CONFIRMED' OR p.payment_method<>'BANK_TRANSFER' OR p.payment_type<>q.payment_type OR p.amount<>q.amount OR f.reservation_id<>q.reservation_id)) OR (q.status<>'CONFIRMED' AND q.payment_id IS NOT NULL)`,
  ],
  [
    'qr_pending_uniqueness',
    `SELECT COUNT(*) n FROM (SELECT hotel_id,reservation_id FROM payment_requests WHERE status='PENDING' GROUP BY hotel_id,reservation_id HAVING COUNT(*)>1) duplicated`,
  ],
  [
    'supplier_payment_balances',
    `SELECT COUNT(*) n FROM stock_receipts r JOIN (SELECT p.receipt_id,SUM(CASE WHEN v.id IS NULL THEN p.amount ELSE 0 END) paid FROM supplier_payments p LEFT JOIN supplier_payment_reversals v ON v.hotel_id=p.hotel_id AND v.payment_id=p.id GROUP BY p.receipt_id) s ON s.receipt_id=r.id WHERE s.paid>r.total_amount OR s.paid<0 OR (r.payment_tracking='UNRECONCILED' AND s.paid<>0)`,
  ],
  [
    'housekeeping_material_documents',
    `SELECT COUNT(*) n FROM housekeeping_material_completions c LEFT JOIN stock_issues s ON s.hotel_id=c.hotel_id AND s.housekeeping_completion_id=c.id WHERE (s.id IS NULL AND COALESCE(TRIM(c.no_materials_reason),'')='') OR (s.id IS NOT NULL AND (s.department<>'HOUSEKEEPING' OR NOT EXISTS(SELECT 1 FROM stock_issue_items i WHERE i.hotel_id=s.hotel_id AND i.issue_id=s.id)))`,
  ],
  [
    'consumable_presets',
    `SELECT COUNT(*) n FROM housekeeping_material_presets p JOIN inventory_items i ON i.hotel_id=p.hotel_id AND i.id=p.item_id WHERE p.quantity<=0 OR i.material_type<>'CONSUMABLE'`,
  ],
  [
    'superseded_slot_invariant',
    `SELECT COUNT(*) n FROM reservation_room_nights WHERE (superseded_at IS NULL AND active_slot <> 1) OR (superseded_at IS NOT NULL AND active_slot IS NOT NULL)`,
  ],
  [
    'reservation_nights',
    `SELECT COUNT(*) n FROM (
    SELECT r.id FROM reservations r LEFT JOIN reservation_rooms rr ON rr.reservation_id=r.id AND rr.superseded_at IS NULL
    LEFT JOIN reservation_room_nights n ON n.reservation_room_id=rr.id AND n.superseded_at IS NULL
    GROUP BY r.id,r.total_amount,r.check_in_date,r.check_out_date
    HAVING COUNT(n.id)<>COUNT(DISTINCT rr.id)*DATEDIFF(r.check_out_date,r.check_in_date) OR COALESCE(SUM(n.nightly_rate),0)<>r.total_amount) invalid`,
  ],
  [
    'night_dates',
    `SELECT COUNT(*) n FROM reservation_room_nights n JOIN reservation_rooms rr ON rr.id=n.reservation_room_id JOIN reservations r ON r.id=rr.reservation_id WHERE n.stay_date<r.check_in_date OR n.stay_date>=r.check_out_date`,
  ],
  [
    'future_inventory_capacity',
    `SELECT COUNT(*) n FROM (
    SELECT rr.hotel_id,rr.room_type_id,n.stay_date,COUNT(*) busy FROM reservation_room_nights n JOIN reservation_rooms rr ON rr.id=n.reservation_room_id JOIN reservations r ON r.id=rr.reservation_id
    WHERE n.stay_date>=CURRENT_DATE() AND r.status IN ('CONFIRMED','PARTIALLY_CHECKED_IN','CHECKED_IN','CHECKED_OUT') GROUP BY rr.hotel_id,rr.room_type_id,n.stay_date) booked
    LEFT JOIN (SELECT hotel_id,room_type_id,COUNT(*) capacity FROM rooms WHERE is_active=1 AND physical_status='ACTIVE' GROUP BY hotel_id,room_type_id) available
    ON available.hotel_id=booked.hotel_id AND available.room_type_id=booked.room_type_id WHERE booked.busy>COALESCE(available.capacity,0)`,
  ],
  [
    'reservation_status_vs_stays',
    `SELECT COUNT(*) n FROM reservations r
    LEFT JOIN (
      SELECT rr.reservation_id, COUNT(rr.id) total_rooms, COUNT(s.id) stay_count,
        SUM(CASE WHEN s.status='CHECKED_OUT' THEN 1 ELSE 0 END) checked_out_count,
        SUM(CASE WHEN rr.room_id IS NOT NULL THEN 1 ELSE 0 END) assigned_rooms
      FROM reservation_rooms rr LEFT JOIN stays s ON s.reservation_room_id=rr.id
      WHERE rr.superseded_at IS NULL
      GROUP BY rr.reservation_id
    ) x ON x.reservation_id=r.id
    WHERE r.status NOT IN ('CHECKED_OUT','CANCELLED','NO_SHOW')
      OR (r.status='CHECKED_OUT' AND (COALESCE(x.total_rooms,0)=0 OR x.stay_count<>x.total_rooms OR x.checked_out_count<>x.total_rooms))
      OR (r.status IN ('CANCELLED','NO_SHOW') AND (COALESCE(x.stay_count,0)<>0 OR COALESCE(x.assigned_rooms,0)<>0))`,
  ],
  [
    'stay_occupancy',
    `SELECT COUNT(*) n FROM stays s LEFT JOIN room_occupancies o ON o.stay_id=s.id JOIN reservation_rooms rr ON rr.id=s.reservation_room_id
    WHERE s.status<>'CHECKED_OUT' OR o.stay_id IS NOT NULL OR s.actual_checkout_at IS NULL OR s.actual_checkout_at<s.actual_checkin_at OR rr.room_id<>s.current_room_id`,
  ],
  [
    'zero_active_room_occupancies',
    `SELECT COUNT(*) n FROM room_occupancies`,
  ],
  [
    'overlapping_stays',
    `SELECT COUNT(*) n FROM stays a JOIN stays b ON a.hotel_id=b.hotel_id AND a.current_room_id=b.current_room_id AND a.id<b.id
    WHERE a.actual_checkin_at<COALESCE(b.actual_checkout_at,'9999-12-31 00:00:00') AND b.actual_checkin_at<COALESCE(a.actual_checkout_at,'9999-12-31 00:00:00')`,
  ],
  [
    'no_stay_during_maintenance_block',
    `SELECT COUNT(*) n FROM stays s
    JOIN reservation_rooms rr ON rr.id=s.reservation_room_id
    JOIN reservation_room_nights n ON n.reservation_room_id=rr.id AND n.superseded_at IS NULL
    JOIN maintenance_blocks b ON b.hotel_id=s.hotel_id AND b.room_id=s.current_room_id AND b.status<>'CANCELLED'
    WHERE n.stay_date >= b.start_date AND n.stay_date < b.end_date`,
  ],
  [
    'folio_room_sources',
    `SELECT COUNT(*) n FROM folio_items f LEFT JOIN reservation_room_nights n ON n.id=f.room_night_id
    LEFT JOIN reservation_rooms rr ON rr.id=n.reservation_room_id LEFT JOIN folios fl ON fl.id=f.folio_id
    WHERE f.source_type='ROOM_NIGHT' AND (n.id IS NULL OR f.source_id<>n.id OR f.hotel_id<>rr.hotel_id OR fl.reservation_id<>rr.reservation_id OR (f.entry_type='DEBIT' AND f.amount<>ROUND(n.nightly_rate,0)))`,
  ],
  [
    'folio_service_sources',
    `SELECT COUNT(*) n FROM folio_items f LEFT JOIN service_order_items i ON i.id=f.service_order_item_id
    LEFT JOIN service_orders s ON s.id=i.service_order_id LEFT JOIN folios fl ON fl.id=f.folio_id
    WHERE f.source_type='SERVICE_ORDER_ITEM' AND (i.id IS NULL OR f.source_id<>i.id OR s.reservation_id<>fl.reservation_id OR s.status<>'COMPLETED' OR (f.entry_type='DEBIT' AND f.amount<>i.line_total))`,
  ],
  [
    'closed_folio_balance',
    `SELECT COUNT(*) n FROM folios f
    LEFT JOIN (SELECT folio_id,SUM(CASE WHEN entry_type='DEBIT' THEN amount ELSE -amount END) total FROM folio_items GROUP BY folio_id) l ON l.folio_id=f.id
    LEFT JOIN (SELECT folio_id,SUM(CASE WHEN payment_type='REFUND' THEN -amount ELSE amount END) total FROM payments WHERE status='CONFIRMED' GROUP BY folio_id) p ON p.folio_id=f.id
    WHERE f.status<>'CLOSED' OR COALESCE(l.total,0)<>COALESCE(p.total,0) OR f.closed_at IS NULL OR EXISTS (SELECT 1 FROM payments pending WHERE pending.folio_id=f.id AND pending.status='PENDING')`,
  ],
  [
    'closed_folio_active_stay',
    `SELECT COUNT(*) n FROM folios f JOIN reservation_rooms rr ON rr.reservation_id=f.reservation_id JOIN stays s ON s.reservation_room_id=rr.id WHERE f.status='CLOSED' AND s.status='CHECKED_IN'`,
  ],
  [
    'refund_totals',
    `SELECT COUNT(*) n FROM payments p JOIN (SELECT original_payment_id,SUM(amount) total FROM payments WHERE payment_type='REFUND' AND status IN ('CONFIRMED','PENDING') GROUP BY original_payment_id) r ON r.original_payment_id=p.id WHERE r.total>p.amount OR p.payment_type='REFUND'`,
  ],
  [
    'receipt_totals',
    `SELECT COUNT(*) n FROM stock_receipts r LEFT JOIN (SELECT receipt_id,SUM(line_total) total FROM stock_receipt_items GROUP BY receipt_id) l ON l.receipt_id=r.id WHERE r.total_amount<>COALESCE(l.total,0)`,
  ],
  [
    'receipt_line_totals',
    `SELECT COUNT(*) n FROM stock_receipt_items WHERE line_total<>ROUND(quantity*unit_price,2) OR quantity<=0`,
  ],
  [
    'stock_ledger',
    `SELECT COUNT(*) n FROM inventory_items i LEFT JOIN (SELECT item_id,SUM(quantity) stock FROM inventory_movements GROUP BY item_id) m ON m.item_id=i.id WHERE i.current_stock<>COALESCE(m.stock,0) OR i.current_stock<0`,
  ],
  [
    'stock_movement_chain',
    `SELECT COUNT(*) n FROM (SELECT previous_stock,current_stock,quantity,LAG(current_stock,1,0) OVER (PARTITION BY item_id ORDER BY id) prior_stock FROM inventory_movements) m WHERE previous_stock<>prior_stock OR current_stock<>previous_stock+quantity OR current_stock<0`,
  ],
  [
    'stock_issue_signs',
    `SELECT COUNT(*) n FROM inventory_movements WHERE (type='RECEIPT' AND quantity<=0) OR (type='ISSUE' AND quantity>=0)`,
  ],
  [
    'stock_receipt_references',
    `SELECT COUNT(*) n FROM inventory_movements m LEFT JOIN stock_receipts r ON r.id=m.reference_id AND r.hotel_id=m.hotel_id
    WHERE m.reference_type='STOCK_RECEIPT' AND (r.id IS NULL OR m.quantity<>(SELECT COALESCE(SUM(quantity),0) FROM stock_receipt_items l WHERE l.receipt_id=r.id AND l.item_id=m.item_id))`,
  ],
  [
    'stock_issue_references',
    `SELECT COUNT(*) n FROM inventory_movements m LEFT JOIN stock_issues r ON r.id=m.reference_id AND r.hotel_id=m.hotel_id
    WHERE m.reference_type='STOCK_ISSUE' AND (r.id IS NULL OR m.quantity<>-(SELECT COALESCE(SUM(quantity),0) FROM stock_issue_items l WHERE l.issue_id=r.id AND l.item_id=m.item_id))`,
  ],
  [
    'stock_adjustment_references',
    `SELECT COUNT(*) n FROM inventory_movements m LEFT JOIN stock_adjustments a ON a.id=m.reference_id AND a.hotel_id=m.hotel_id
    WHERE m.reference_type='STOCK_ADJUSTMENT' AND (a.id IS NULL OR m.quantity<>a.difference OR m.current_stock<>a.actual_quantity OR m.previous_stock<>a.system_quantity)`,
  ],
  [
    'housekeeping_links',
    `SELECT COUNT(*) n FROM housekeeping_tasks t JOIN rooms r ON r.id=t.room_id
    WHERE t.status<>'COMPLETED' OR t.active_room_id IS NOT NULL`,
  ],
  [
    'housekeeping_audit_actions',
    `SELECT COUNT(*) n FROM housekeeping_tasks t
    WHERE t.status='COMPLETED' AND (
      NOT EXISTS (SELECT 1 FROM operations_audit_logs a WHERE a.hotel_id=t.hotel_id AND a.task_id=t.id AND a.action='TASK_COMPLETE')
      OR NOT EXISTS (SELECT 1 FROM operations_audit_logs a WHERE a.hotel_id=t.hotel_id AND a.task_id=t.id AND a.action='INSPECTION_PASSED')
    )`,
  ],
  [
    'maintenance_links',
    `SELECT COUNT(*) n FROM maintenance_blocks b JOIN rooms r ON r.id=b.room_id WHERE b.status<>'RELEASED' OR b.released_at IS NULL`,
  ],
  [
    'room_maintenance_block_sync',
    `SELECT COUNT(*) n FROM rooms r WHERE r.physical_status='MAINTENANCE' OR r.maintenance_managed=1 OR r.housekeeping_status<>'READY'`,
  ],
  [
    'subscription_overlaps',
    `SELECT COUNT(*) n FROM hotel_subscription_periods a JOIN hotel_subscription_periods b ON a.hotel_id=b.hotel_id AND a.id<b.id WHERE a.starts_on<=b.ends_on AND b.starts_on<=a.ends_on`,
  ],
  [
    'staff_guest_name_separation',
    `SELECT COUNT(*) n FROM guests g JOIN staff_users s ON LOWER(TRIM(g.full_name)) = LOWER(TRIM(s.full_name))`,
  ],
  [
    'no_overdue_stays',
    `SELECT COUNT(*) n FROM stays s WHERE s.status='CHECKED_IN'`,
  ],
  [
    'no_stale_confirmed_reservations',
    `SELECT COUNT(*) n FROM reservations WHERE status IN ('CONFIRMED','PARTIALLY_CHECKED_IN','CHECKED_IN')`,
  ],
  [
    'no_expired_active_blocks',
    `SELECT COUNT(*) n FROM maintenance_blocks WHERE status IN ('ACTIVE','SCHEDULED')`,
  ],
];

export interface MonthlyHotelMetrics {
  month: string;
  reservationsCreated: number;
  actualCheckins: number;
  actualCheckouts: number;
  cancelledReservations: number;
  noShowReservations: number;
  occupiedRoomNights: number | null;
  sellableRoomNights: number;
  occupancyRate: number | null;
  operationalAdr: string | null;
  operationalRevpar: string | null;
  roomCharges: string;
  serviceCharges: string;
  netBilledCharges: string;
  netCashCollected: string;
  procurementExpense: string;
  procurementReceipts: number;
  netSupplierPaid: string;
  netCashAfterSupplies: string;
  completedHousekeeping: number;
  inspectedHousekeeping: number;
  maintenanceBlockedNights: number;
}

export async function verifyHistoricalQ4Dataset(
  prisma: PrismaClient,
  env: Env,
  options: { allowRemote?: boolean } = {},
) {
  const results: { name: string; failures: number; detail?: string }[] = [];
  const target = new URL(env.DATABASE_URL);
  if (
    !options.allowRemote &&
    (env.NODE_ENV === 'production' || !['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname))
  ) {
    throw new Error('Local verification only');
  }
  const actual = await prisma.$queryRaw<{ name: string }[]>`SELECT DATABASE() AS name`;
  if (actual[0]?.name !== target.pathname.slice(1)) {
    throw new Error('Verification database mismatch');
  }

  // 1. Dynamic FK verification across all tables
  const relations = await prisma.$queryRaw<
    {
      constraintName: string;
      childTable: string;
      childColumn: string;
      parentTable: string;
      parentColumn: string;
    }[]
  >`
    SELECT CONSTRAINT_NAME constraintName, TABLE_NAME childTable, COLUMN_NAME childColumn,
           REFERENCED_TABLE_NAME parentTable, REFERENCED_COLUMN_NAME parentColumn
    FROM information_schema.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL
    ORDER BY TABLE_NAME, CONSTRAINT_NAME, ORDINAL_POSITION`;

  const grouped = new Map<string, typeof relations>();
  for (const row of relations) {
    const key = `${row.childTable}.${row.constraintName}`;
    grouped.set(key, [...(grouped.get(key) ?? []), row]);
  }
  for (const [name, columns] of grouped) {
    const row = columns[0]!;
    const join = columns
      .map(
        (column) =>
          `c.${sqlIdentifier(column.childColumn)}=p.${sqlIdentifier(column.parentColumn)}`,
      )
      .join(' AND ');
    const required = columns
      .map((column) => `c.${sqlIdentifier(column.childColumn)} IS NOT NULL`)
      .join(' AND ');
    const counts = await prisma.$queryRawUnsafe<{ n: bigint }[]>(
      `SELECT COUNT(*) n FROM ${sqlIdentifier(row.childTable)} c LEFT JOIN ${sqlIdentifier(row.parentTable)} p ON ${join} WHERE ${required} AND p.${sqlIdentifier(row.parentColumn)} IS NULL`,
    );
    results.push({ name: `foreign_key:${name}`, failures: Number(counts[0]!.n) });
  }

  // 2. SQL consistency checks
  for (const [name, sql] of sqlChecks) {
    const counts = await prisma.$queryRawUnsafe<{ n: bigint }[]>(sql);
    results.push({ name, failures: Number(counts[0]!.n) });
  }

  // 3. Vietnamese role names
  const roles = await prisma.role.findMany();
  const expectedRoleNames = new Map<string, string>(vietnameseRoles.map((r) => [r.code, r.name]));
  const badRoles = roles.filter((r) => expectedRoleNames.get(r.code) !== r.name).length;
  results.push({ name: 'vietnamese_role_names', failures: badRoles + (roles.length !== 6 ? 1 : 0) });

  // 4. Stay calendar dates
  const hotels = await prisma.hotel.findMany({ orderBy: { id: 'asc' } });
  const tzByHotel = new Map(hotels.map((h) => [String(h.id), h.timezone] as const));
  const stays = await prisma.stay.findMany({
    include: { reservationRoom: { include: { reservation: true } } },
  });
  results.push({
    name: 'stay_calendar_dates',
    failures: stays.filter((stay) => {
      const arrived = localDay(tzByHotel.get(String(stay.hotelId))!, stay.actualCheckinAt);
      return (
        arrived < dateOnly(stay.reservationRoom.reservation.checkInDate) ||
        arrived >= dateOnly(stay.reservationRoom.reservation.checkOutDate)
      );
    }).length,
  });

  // 5. Guest document encryption roundtrip
  const crypto = new GuestCrypto(env);
  const guests = await prisma.guest.findMany({
    where: { documentNumberCiphertext: { not: null } },
  });
  let cryptoFailures = 0;
  for (const guest of guests) {
    try {
      const plaintext = crypto.decrypt(guest.hotelId, guest.documentNumberCiphertext!);
      if (crypto.fingerprint(guest.hotelId, plaintext) !== guest.documentNumberHash) {
        cryptoFailures++;
      }
    } catch {
      cryptoFailures++;
    }
  }
  results.push({ name: 'guest_document_roundtrip', failures: cryptoFailures });

  // 6. Hotel plan limits & active subscription coverage for today
  let limitFailures = 0;
  for (const hotel of hotels) {
    const todayDate = new Date(`${localDay(hotel.timezone)}T00:00:00Z`);
    const period = await prisma.hotelSubscriptionPeriod.findFirst({
      where: { hotelId: hotel.id, startsOn: { lte: todayDate }, endsOn: { gte: todayDate } },
      orderBy: [{ startsOn: 'desc' }, { id: 'desc' }],
    });
    if (!period) {
      limitFailures++;
      continue;
    }
    const activeRooms = await prisma.room.count({ where: { hotelId: hotel.id, isActive: true } });
    const activeStaff = await prisma.staffUser.count({
      where: { hotelId: hotel.id, isActive: true },
    });
    if (
      (period.roomLimit != null && activeRooms > period.roomLimit) ||
      (period.staffLimit != null && activeStaff > period.staffLimit)
    ) {
      limitFailures++;
    }
  }
  results.push({ name: 'hotel_plan_limits', failures: limitFailures });

  // 7. Live ReportService & SupplyWorkflow verification across Months 10, 11, 12 + Q4 rollup!
  const reportService = new ReportService(new PrismaReportRepository(prisma), env);
  const supplyService = new SupplyWorkflow(prisma);

  const monthRanges = [
    { label: '2026-10', startDate: '2026-10-01', endDate: '2026-11-01' },
    { label: '2026-11', startDate: '2026-11-01', endDate: '2026-12-01' },
    { label: '2026-12', startDate: '2026-12-01', endDate: '2026-12-16' },
  ] as const;

  let monthlyCoverageFailures = 0;
  let occupancyCompleteFailures = 0;
  let cashflowPositiveFailures = 0;
  let rollupConsistencyFailures = 0;
  let dashboardCleanFailures = 0;
  const hotelSummaries: {
    id: string;
    code: string;
    name: string;
    months: MonthlyHotelMetrics[];
    q4Totals: {
      roomCharges: string;
      serviceCharges: string;
      netBilledCharges: string;
      netCashCollected: string;
      procurementExpense: string;
      netSupplierPaid: string;
      netCashAfterSupplies: string;
      supplierOutstanding: string;
      folioOutstanding: string;
      occupiedRoomNights: number | null;
      occupancyRate: number | null;
    };
  }[] = [];

  for (const hotel of hotels) {
    const scope = { hotelId: hotel.id, role: 'ADMIN' as const };
    const monthMetrics: MonthlyHotelMetrics[] = [];

    for (const m of monthRanges) {
      const query = { startDate: m.startDate, endDate: m.endDate, groupBy: 'month' as const };
      const [rev, occ, res, ops, proc] = await Promise.all([
        reportService.revenue(scope, query),
        reportService.occupancy(scope, query),
        reportService.reservations(scope, query),
        reportService.operations(scope, query),
        reportService.procurement(scope, query),
      ]);

      const occFinance = occ.summary as {
        operationalAdr?: string | null;
        operationalRevpar?: string | null;
      };
      const metrics: MonthlyHotelMetrics = {
        month: m.label,
        reservationsCreated: Number(res.summary.reservationsCreated),
        actualCheckins: Number(res.summary.actualCheckins),
        actualCheckouts: Number(res.summary.actualCheckouts),
        cancelledReservations: Number(res.summary.cancelledReservations),
        noShowReservations: Number(res.summary.noShowReservations),
        occupiedRoomNights: occ.summary.occupiedRoomNights,
        sellableRoomNights: occ.summary.sellableRoomNights,
        occupancyRate: occ.summary.occupancyRate,
        operationalAdr: occFinance.operationalAdr ?? null,
        operationalRevpar: occFinance.operationalRevpar ?? null,
        roomCharges: String(rev.summary.roomCharges),
        serviceCharges: String(rev.summary.serviceCharges),
        netBilledCharges: String(rev.summary.netBilledCharges),
        netCashCollected: String(rev.summary.netCashCollected),
        procurementExpense: proc.summary.totalExpense,
        procurementReceipts: proc.summary.receiptCount,
        netSupplierPaid: String(rev.summary.netSupplierPaid),
        netCashAfterSupplies: String(rev.summary.netCashAfterSupplies),
        completedHousekeeping: ops.housekeeping?.period.completedHousekeepingTasks ?? 0,
        inspectedHousekeeping: ops.housekeeping?.period.inspectedHousekeepingTasks ?? 0,
        maintenanceBlockedNights: ops.maintenance?.period.maintenanceBlockedRoomNights ?? 0,
      };
      monthMetrics.push(metrics);

      // Verify non-zero metrics in every single month 10, 11, 12
      if (
        metrics.reservationsCreated <= 0 ||
        metrics.actualCheckins <= 0 ||
        metrics.actualCheckouts <= 0 ||
        Number(metrics.roomCharges) <= 0 ||
        Number(metrics.serviceCharges) <= 0 ||
        Number(metrics.netCashCollected) <= 0 ||
        metrics.procurementReceipts <= 0 ||
        Number(metrics.procurementExpense) <= 0 ||
        Number(metrics.netSupplierPaid) <= 0 ||
        metrics.completedHousekeeping <= 0 ||
        metrics.inspectedHousekeeping <= 0 ||
        metrics.maintenanceBlockedNights <= 0 ||
        (metrics.occupiedRoomNights ?? 0) <= 0
      ) {
        monthlyCoverageFailures++;
      }

      // Verify occupancy completeness (zero unclosed, missing price, conflicts; valid 0 < rate <= 100)
      if (
        occ.summary.unclosedDays > 0 ||
        occ.summary.missingPriceNights > 0 ||
        occ.summary.conflictingRoomNights > 0 ||
        occ.summary.occupancyRate === null ||
        occ.summary.occupancyRate <= 0 ||
        occ.summary.occupancyRate > 100
      ) {
        occupancyCompleteFailures++;
      }

      // Verify netCashAfterSupplies > 0 in each month
      if (new Money(metrics.netCashAfterSupplies).lte(0)) {
        cashflowPositiveFailures++;
      }
    }

    // Full Q4 rollup verification + Supplier finance + Outstanding + Today Dashboard
    const adminStaff = await prisma.staffUser.findFirstOrThrow({
      where: { hotelId: hotel.id, isActive: true, role: { code: 'ADMIN' } },
      orderBy: { id: 'asc' },
    });
    const q4Query = { startDate: '2026-10-01', endDate: '2026-12-16', groupBy: 'month' as const };
    const [q4Rev, q4Occ, q4Proc, q4Out, supFin, dash] = await Promise.all([
      reportService.revenue(scope, q4Query),
      reportService.occupancy(scope, q4Query),
      reportService.procurement(scope, q4Query),
      reportService.outstanding(scope, {
        startDate: '2026-10-01',
        endDate: '2026-12-16',
        page: 1,
        limit: 20,
        sortBy: 'outstandingBalance',
        sortOrder: 'desc',
      }),
      supplyService.supplierFinance(
        { hotelId: hotel.id, actorId: adminStaff.id, role: 'ADMIN' },
        {
          startDate: '2026-10-01',
          endDate: '2026-12-16',
          page: 1,
          limit: 20,
        },
      ),
      reportService.dashboard(scope, {}),
    ]);

    const sumMoney = (vals: string[]) =>
      vals.reduce((acc, v) => acc.add(v), new Money(0)).toFixed(2);
    const sumRoomCharges = sumMoney(monthMetrics.map((m) => m.roomCharges));
    const sumServiceCharges = sumMoney(monthMetrics.map((m) => m.serviceCharges));
    const sumNetBilled = sumMoney(monthMetrics.map((m) => m.netBilledCharges));
    const sumNetCash = sumMoney(monthMetrics.map((m) => m.netCashCollected));
    const sumSupPaid = sumMoney(monthMetrics.map((m) => m.netSupplierPaid));
    const sumProcExp = sumMoney(monthMetrics.map((m) => m.procurementExpense));
    const sumOccupied = monthMetrics.reduce((acc, m) => acc + (m.occupiedRoomNights ?? 0), 0);

    if (
      sumRoomCharges !== String(q4Rev.summary.roomCharges) ||
      sumServiceCharges !== String(q4Rev.summary.serviceCharges) ||
      sumNetBilled !== String(q4Rev.summary.netBilledCharges) ||
      sumNetCash !== String(q4Rev.summary.netCashCollected) ||
      sumSupPaid !== String(q4Rev.summary.netSupplierPaid) ||
      supFin.netPaidOut !== String(q4Rev.summary.netSupplierPaid) ||
      supFin.unreconciledCount !== 0 ||
      sumProcExp !== q4Proc.summary.totalExpense ||
      sumOccupied !== q4Occ.summary.occupiedRoomNights ||
      String(q4Rev.summary.netBilledCharges) !== String(q4Rev.summary.netCashCollected) ||
      q4Out.summary.outstandingBalance !== '0.00' ||
      q4Rev.series.length !== 3 ||
      q4Occ.series.length !== 3 ||
      q4Proc.series.length !== 3
    ) {
      rollupConsistencyFailures++;
    }

    const dashFinance = dash.finance as Record<string, unknown> | undefined;
    if (
      !dash.rooms ||
      dash.rooms.occupied !== 0 ||
      dash.rooms.dirty !== 0 ||
      dash.rooms.underMaintenance !== 0 ||
      dash.reservations.expectedArrivals !== 0 ||
      dash.reservations.expectedDepartures !== 0 ||
      String(dashFinance?.netCashCollected ?? '0.00') !== '0.00' ||
      String(dashFinance?.outstandingBalance ?? '0.00') !== '0.00'
    ) {
      dashboardCleanFailures++;
    }

    hotelSummaries.push({
      id: String(hotel.id),
      code: hotel.code,
      name: hotel.name,
      months: monthMetrics,
      q4Totals: {
        roomCharges: String(q4Rev.summary.roomCharges),
        serviceCharges: String(q4Rev.summary.serviceCharges),
        netBilledCharges: String(q4Rev.summary.netBilledCharges),
        netCashCollected: String(q4Rev.summary.netCashCollected),
        procurementExpense: q4Proc.summary.totalExpense,
        netSupplierPaid: String(q4Rev.summary.netSupplierPaid),
        netCashAfterSupplies: String(q4Rev.summary.netCashAfterSupplies),
        supplierOutstanding: supFin.outstandingAmount,
        folioOutstanding: q4Out.summary.outstandingBalance,
        occupiedRoomNights: q4Occ.summary.occupiedRoomNights,
        occupancyRate: q4Occ.summary.occupancyRate,
      },
    });
  }

  results.push({ name: 'monthly_q4_coverage', failures: monthlyCoverageFailures });
  results.push({ name: 'occupancy_report_complete', failures: occupancyCompleteFailures });
  results.push({ name: 'cashflow_after_supplies_positive', failures: cashflowPositiveFailures });
  results.push({ name: 'q4_monthly_rollup_consistent', failures: rollupConsistencyFailures });
  results.push({ name: 'dashboard_today_clean', failures: dashboardCleanFailures });

  // 8. Row counts per table
  const tables = await prisma.$queryRaw<{ name: string }[]>`
    SELECT TABLE_NAME name FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
    ORDER BY TABLE_NAME`;
  const counts: Record<string, number> = {};
  for (const table of tables) {
    counts[table.name] = Number(
      (
        await prisma.$queryRawUnsafe<{ n: bigint }[]>(
          `SELECT COUNT(*) n FROM ${sqlIdentifier(table.name)}`,
        )
      )[0]!.n,
    );
  }

  return {
    ok: results.every((result) => result.failures === 0),
    checkedAt: new Date().toISOString(),
    database: actual[0]!.name,
    foreignKeyCount: grouped.size,
    checks: results,
    counts,
    hotelSummaries,
  };
}
