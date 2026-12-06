import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';
import { BOOKING_SOURCES } from '../reservations/reservation.schema.js';
import type { OutstandingQuery } from './report.schema.js';
import type {
  AggregateRow,
  BalanceRow,
  DbNumber,
  OccupancyRow,
  ReportDay,
  ReportRepository,
} from './report.types.js';

// All input values are bound. The SQL fragments below contain only static identifiers.
// Each query returns aggregates; no payment, guest, or stay ledger is loaded into Node.
export const dayTable = (days: ReportDay[]) =>
  Prisma.join(
    days.map(
      (day) => Prisma.sql`
  SELECT CAST(${day.date} AS CHAR(10)) AS date, CAST(${day.from} AS DATETIME(3)) AS starts,
    CAST(${day.until} AS DATETIME(3)) AS ends`,
    ),
    ' UNION ALL ',
  );

// A run of 24-hour business days can use arithmetic to find a row's day.
// Keep clipped days and changes in the hotel's UTC offset as separate spans.
const daySpans = (days: ReportDay[]) => {
  const spans: { date: string; from: Date; until: Date; count: number }[] = [];
  for (const day of days) {
    if (day.from >= day.until) continue;
    const prev = spans.at(-1);
    const duration = 86_400_000;
    if (
      prev &&
      prev.until.getTime() === day.from.getTime() &&
      prev.until.getTime() - prev.from.getTime() === prev.count * duration &&
      day.until.getTime() - day.from.getTime() === duration
    ) {
      prev.until = day.until;
      prev.count++;
    } else spans.push({ ...day, count: 1 });
  }
  return spans;
};

const spanTable = (spans: ReturnType<typeof daySpans>) =>
  Prisma.join(
    spans.map(
      (span) => Prisma.sql`SELECT CAST(${span.date} AS DATE) AS first_date,
        CAST(${span.from} AS DATETIME(3)) AS starts, CAST(${span.until} AS DATETIME(3)) AS ends,
        ${span.count} AS day_count`,
    ),
    ' UNION ALL ',
  );

const eventDate = (time: Prisma.Sql) => Prisma.sql`CAST(DATE_ADD(d.first_date,
  INTERVAL LEAST(TIMESTAMPDIFF(DAY, d.starts, ${time}), d.day_count - 1) DAY) AS CHAR(10))`;

const blockedAtNightEnd = (hotelId: bigint) => Prisma.sql`EXISTS(SELECT 1 FROM maintenance_blocks b
  WHERE b.hotel_id = ${hotelId} AND b.room_id = r.id AND b.status <> 'CANCELLED'
    AND b.start_date <= CAST(d.date AS DATE) AND b.created_at < d.ends
    AND (b.status IN ('ACTIVE', 'SCHEDULED') OR b.released_at >= d.ends))`;

export class PrismaReportRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly tx?: Prisma.TransactionClient,
  ) {}
  private get db() {
    return this.tx ?? this.prisma;
  }
  snapshot<T>(action: (repository: ReportRepository) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) => action(new PrismaReportRepository(this.prisma, tx)), {
      isolationLevel: 'RepeatableRead',
      maxWait: 5000,
      timeout: 20000,
    });
  }
  async hotel(hotelId: bigint) {
    return this.db.hotel.findUnique({ where: { id: hotelId }, select: { timezone: true } });
  }
  async roomTypeExists(hotelId: bigint, id: bigint) {
    return !!(await this.db.roomType.findFirst({ where: { hotelId, id }, select: { id: true } }));
  }
  async financialActivity(hotelId: bigint, days: ReportDay[], charges: boolean, method?: string) {
    const spans = daySpans(days);
    if (!spans.length) return [];
    const from = spans[0]!.from,
      until = spans.at(-1)!.until;
    const chargeQuery = charges
      ? Prisma.sql`
      UNION ALL
      SELECT ${eventDate(Prisma.sql`i.created_at`)} AS date,
        CASE WHEN i.entry_type = 'CREDIT' THEN 'adjustmentCredits'
        WHEN i.source_type = 'ROOM_NIGHT' THEN 'roomCharges'
        WHEN i.source_type = 'SERVICE_ORDER_ITEM' THEN 'serviceCharges'
        ELSE 'adjustmentDebits' END AS metric, SUM(i.amount) AS value, '' AS category
      FROM folio_items i JOIN spans d ON i.created_at >= d.starts AND i.created_at < d.ends
      WHERE i.hotel_id = ${hotelId} AND i.created_at >= ${from} AND i.created_at < ${until}
      GROUP BY date, metric`
      : Prisma.empty;
    return this.db.$queryRaw<AggregateRow[]>(Prisma.sql`
      WITH spans AS (${spanTable(spans)}), receipts AS (
        SELECT ${eventDate(Prisma.sql`p.processed_at`)} AS date,
          p.payment_type, p.payment_method, SUM(p.amount) AS amount, COUNT(*) AS n
        FROM payments p JOIN spans d ON p.processed_at >= d.starts AND p.processed_at < d.ends
        WHERE p.hotel_id = ${hotelId} AND p.status = 'CONFIRMED'
          AND p.processed_at >= ${from} AND p.processed_at < ${until}
          ${method ? Prisma.sql`AND p.payment_method = ${method}` : Prisma.empty}
        GROUP BY date, p.payment_type, p.payment_method
      )
      SELECT /*+ MAX_EXECUTION_TIME(10000) */ date,
        CASE payment_type WHEN 'PAYMENT' THEN 'successfulPayments' WHEN 'DEPOSIT' THEN 'successfulDeposits'
          ELSE 'successfulRefunds' END AS metric, amount AS value, '' AS category FROM receipts
      UNION ALL SELECT date,
        CASE payment_type WHEN 'PAYMENT' THEN 'paymentCount' WHEN 'DEPOSIT' THEN 'depositCount'
          ELSE 'refundCount' END, n, '' FROM receipts
      UNION ALL SELECT date, CASE payment_method WHEN 'CASH' THEN 'cashPayments' ELSE 'bankTransferPayments' END,
        amount, '' FROM receipts WHERE payment_type <> 'REFUND'
      UNION ALL SELECT ${eventDate(Prisma.sql`p.paid_at`)} AS date, 'supplierPayments', SUM(p.amount), ''
        FROM supplier_payments p JOIN spans d ON p.paid_at>=d.starts AND p.paid_at<d.ends
        WHERE p.hotel_id=${hotelId} AND p.paid_at>=${from} AND p.paid_at<${until}
        ${method ? Prisma.sql`AND p.payment_method=${method}` : Prisma.empty}
        GROUP BY date
      UNION ALL SELECT ${eventDate(Prisma.sql`r.reversed_at`)} AS date, 'supplierReversals', SUM(p.amount), ''
        FROM supplier_payment_reversals r JOIN spans d ON r.reversed_at>=d.starts AND r.reversed_at<d.ends
        JOIN supplier_payments p ON p.hotel_id=r.hotel_id AND p.id=r.payment_id
        WHERE r.hotel_id=${hotelId} AND r.reversed_at>=${from} AND r.reversed_at<${until}
        ${method ? Prisma.sql`AND p.payment_method=${method}` : Prisma.empty}
        GROUP BY date
      ${chargeQuery}`);
  }
  private balanceTable(hotelId: bigint, cutoff: Date) {
    return Prisma.sql`
      ledger AS (
        SELECT folio_id, SUM(CASE entry_type WHEN 'DEBIT' THEN amount ELSE -amount END) AS amount
        FROM folio_items WHERE hotel_id = ${hotelId} AND created_at < ${cutoff} GROUP BY folio_id
        UNION ALL
        SELECT folio_id, SUM(CASE payment_type WHEN 'REFUND' THEN amount ELSE -amount END)
        FROM payments WHERE hotel_id = ${hotelId} AND status = 'CONFIRMED' AND processed_at < ${cutoff}
        GROUP BY folio_id
      ), balances AS (
        SELECT folio_id, SUM(amount) AS balance FROM ledger GROUP BY folio_id
      )`;
  }
  async balance(hotelId: bigint, cutoff: Date): Promise<BalanceRow> {
    const rows = await this.db.$queryRaw<BalanceRow[]>(Prisma.sql`
      WITH ${this.balanceTable(hotelId, cutoff)}
      SELECT /*+ MAX_EXECUTION_TIME(10000) */ COALESCE(SUM(balance), 0) AS outstandingBalance,
        COALESCE(SUM(GREATEST(balance, 0)), 0) AS accountsReceivable,
        COALESCE(SUM(GREATEST(-balance, 0)), 0) AS customerCredits,
        COUNT(CASE WHEN balance <> 0 THEN 1 END) AS folioCount FROM balances`);
    return rows[0]!;
  }
  async outstanding(hotelId: bigint, cutoff: Date, query: OutstandingQuery) {
    const sort = query.sortBy === 'folioId' ? Prisma.sql`folio_id` : Prisma.sql`balance`;
    const direction = query.sortOrder === 'asc' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    return this.db.$queryRaw<{ folioId: bigint; outstandingBalance: Prisma.Decimal }[]>(Prisma.sql`
      WITH ${this.balanceTable(hotelId, cutoff)}
      SELECT /*+ MAX_EXECUTION_TIME(10000) */ folio_id AS folioId, balance AS outstandingBalance
      FROM balances WHERE balance <> 0 ORDER BY ${sort} ${direction}, folio_id ASC
      LIMIT ${query.limit} OFFSET ${(query.page - 1) * query.limit}`);
  }
  async occupancy(hotelId: bigint, days: ReportDay[], roomTypeId?: bigint) {
    const firstCutoff = days[0]!.until,
      lastCutoff = days.at(-1)!.until;
    // A night belongs to the room occupied immediately before the next local midnight.
    // The first transfer at/after that instant identifies the earlier room. Transfers
    // before that instant never multiply the stay. Same-day use is not an overnight.
    return this.db.$queryRaw<OccupancyRow[]>(Prisma.sql`
      WITH days AS (${dayTable(days)}), capacity AS (
        SELECT d.date, COUNT(r.id) AS total,
          COALESCE(SUM(${blockedAtNightEnd(hotelId)}), 0) AS blocked
        FROM days d LEFT JOIN rooms r ON r.hotel_id = ${hotelId} AND r.created_at < d.ends
          ${roomTypeId ? Prisma.sql`AND r.room_type_id = ${roomTypeId}` : Prisma.empty}
        GROUP BY d.date
      ), overnight AS (
        SELECT d.date, s.id, CASE WHEN r.currency = 'VND' THEN n.nightly_rate ELSE NULL END AS nightly_rate,
          COALESCE((SELECT t.from_room_id FROM room_transfers t
            WHERE t.hotel_id = ${hotelId} AND t.stay_id = s.id AND t.transferred_at >= d.ends
            ORDER BY t.transferred_at ASC, t.id ASC LIMIT 1), s.current_room_id) AS room_id
        FROM stays s STRAIGHT_JOIN days d ON s.actual_checkin_at < d.ends
          AND (s.actual_checkout_at IS NULL OR s.actual_checkout_at >= d.ends)
        JOIN reservation_rooms rr ON rr.id = s.reservation_room_id AND rr.hotel_id = ${hotelId}
        JOIN reservations r ON r.id = rr.reservation_id AND r.hotel_id = ${hotelId}
          AND r.status NOT IN ('CANCELLED', 'NO_SHOW')
        LEFT JOIN reservation_room_nights n ON n.reservation_room_id = rr.id AND n.stay_date = CAST(d.date AS DATE) AND n.superseded_at IS NULL
        WHERE s.hotel_id = ${hotelId} AND s.actual_checkin_at < ${lastCutoff}
          AND (s.actual_checkout_at IS NULL OR s.actual_checkout_at >= ${firstCutoff})
          ${roomTypeId ? Prisma.sql`AND s.room_type_id = ${roomTypeId}` : Prisma.empty}
      ), occupied AS (
        SELECT date, COUNT(DISTINCT room_id) AS n, SUM(nightly_rate) AS value,
          SUM(nightly_rate IS NULL) AS missing, COUNT(*) - COUNT(DISTINCT room_id) AS conflicts
        FROM overnight GROUP BY date
      )
      SELECT /*+ MAX_EXECUTION_TIME(10000) */ c.date, c.total AS totalRoomNights,
        c.blocked AS maintenanceBlockedRoomNights, COALESCE(o.n, 0) AS occupiedRoomNights,
        COALESCE(o.value, 0) AS roomSalesValue, COALESCE(o.missing, 0) AS missingPriceNights,
        COALESCE(o.conflicts, 0) AS conflictingRoomNights
      FROM capacity c LEFT JOIN occupied o ON o.date = c.date ORDER BY c.date`);
  }
  async maintenanceRoomNights(hotelId: bigint, days: ReportDay[]) {
    const rows = await this.db.$queryRaw<{ nights: DbNumber }[]>(Prisma.sql`
      WITH days AS (${dayTable(days)})
      SELECT /*+ MAX_EXECUTION_TIME(10000) */ COUNT(*) AS nights FROM days d
      JOIN rooms r ON r.hotel_id = ${hotelId} AND r.created_at < d.ends
      WHERE ${blockedAtNightEnd(hotelId)}`);
    return rows[0]!.nights;
  }
  async reservations(hotelId: bigint, days: ReportDay[]) {
    const first = days[0]!;
    const last = days[days.length - 1]!;
    return this.db.$queryRaw<AggregateRow[]>(Prisma.sql`
      WITH spans AS (${spanTable(daySpans(days))}), created AS (
        SELECT ${eventDate(Prisma.sql`r.created_at`)} AS date,
          CASE WHEN r.booking_source IN (${Prisma.join([...BOOKING_SOURCES])})
          THEN UPPER(r.booking_source) ELSE 'OTHER' END AS source, COUNT(*) AS n,
          SUM(r.status = 'CONFIRMED') AS confirmed, SUM(r.status = 'NO_SHOW') AS noShows
        FROM reservations r JOIN spans d ON r.created_at >= d.starts AND r.created_at < d.ends
        WHERE r.hotel_id = ${hotelId} AND r.created_at >= ${first.from} AND r.created_at < ${last.until}
        GROUP BY date, source
      ), arrivals AS (
        SELECT CAST(r.check_in_date AS CHAR(10)) AS date, SUM(s.id IS NULL) AS n
        FROM reservations r
        JOIN reservation_rooms rr ON rr.reservation_id = r.id AND rr.hotel_id = ${hotelId} AND rr.superseded_at IS NULL
        LEFT JOIN stays s ON s.reservation_room_id = rr.id AND s.hotel_id = ${hotelId}
        WHERE r.hotel_id = ${hotelId} AND r.status NOT IN ('CANCELLED', 'NO_SHOW')
          AND r.check_in_date BETWEEN CAST(${first.date} AS DATE) AND CAST(${last.date} AS DATE)
        GROUP BY r.check_in_date
      ), departures AS (
        SELECT CAST(r.check_out_date AS CHAR(10)) AS date, SUM(s.actual_checkout_at IS NULL) AS n
        FROM reservations r
        JOIN reservation_rooms rr ON rr.reservation_id = r.id AND rr.hotel_id = ${hotelId} AND rr.superseded_at IS NULL
        LEFT JOIN stays s ON s.reservation_room_id = rr.id AND s.hotel_id = ${hotelId}
        WHERE r.hotel_id = ${hotelId} AND r.status NOT IN ('CANCELLED', 'NO_SHOW')
          AND r.check_out_date BETWEEN CAST(${first.date} AS DATE) AND CAST(${last.date} AS DATE)
        GROUP BY r.check_out_date
      )
      SELECT /*+ MAX_EXECUTION_TIME(10000) */ date, 'reservationsCreated' AS metric, n AS value, '' AS category FROM created
      UNION ALL SELECT date, 'bookingSource', n, source FROM created
      UNION ALL SELECT date, 'confirmedReservationsInCreatedCohort', confirmed, '' FROM created
      UNION ALL SELECT date, 'noShowReservationsInCreatedCohort', noShows, '' FROM created
      UNION ALL SELECT ${eventDate(Prisma.sql`r.cancelled_at`)} AS date, 'cancelledReservations', COUNT(*), ''
        FROM reservations r JOIN spans d ON r.cancelled_at >= d.starts AND r.cancelled_at < d.ends
        WHERE r.hotel_id = ${hotelId} AND r.status = 'CANCELLED'
          AND r.cancelled_at >= ${first.from} AND r.cancelled_at < ${last.until} GROUP BY date
      UNION ALL SELECT ${eventDate(Prisma.sql`rr.created_at`)} AS date, 'reservationRoomsCreated', COUNT(*), ''
        FROM reservation_rooms rr JOIN spans d ON rr.created_at >= d.starts AND rr.created_at < d.ends
        WHERE rr.hotel_id = ${hotelId} AND rr.superseded_at IS NULL
          AND rr.created_at >= ${first.from} AND rr.created_at < ${last.until} GROUP BY date
      UNION ALL SELECT date, 'expectedArrivals', n, '' FROM arrivals
      UNION ALL SELECT date, 'expectedDepartures', n, '' FROM departures
      UNION ALL SELECT ${eventDate(Prisma.sql`s.actual_checkin_at`)} AS date, 'actualCheckins', COUNT(*), ''
        FROM stays s JOIN spans d ON s.actual_checkin_at >= d.starts AND s.actual_checkin_at < d.ends
        WHERE s.hotel_id = ${hotelId}
          AND s.actual_checkin_at >= ${first.from} AND s.actual_checkin_at < ${last.until} GROUP BY date
      UNION ALL SELECT ${eventDate(Prisma.sql`s.actual_checkout_at`)} AS date, 'actualCheckouts', COUNT(*), ''
        FROM stays s JOIN spans d ON s.actual_checkout_at >= d.starts AND s.actual_checkout_at < d.ends
        WHERE s.hotel_id = ${hotelId}
          AND s.actual_checkout_at >= ${first.from} AND s.actual_checkout_at < ${last.until} GROUP BY date`);
  }
  async roomSnapshot(hotelId: bigint, today: string) {
    const rows = await this.db.$queryRaw<Record<string, DbNumber>[]>(Prisma.sql`
      WITH state AS (
        SELECT r.is_active, r.physical_status, r.housekeeping_status,
          EXISTS(SELECT 1 FROM room_occupancies o JOIN stays s ON s.id = o.stay_id AND s.hotel_id = ${hotelId}
            AND s.status = 'CHECKED_IN' WHERE o.hotel_id = ${hotelId} AND o.room_id = r.id) AS occupied,
          EXISTS(SELECT 1 FROM maintenance_blocks b WHERE b.hotel_id = ${hotelId} AND b.room_id = r.id
            AND b.status IN ('ACTIVE', 'SCHEDULED') AND b.start_date <= CAST(${today} AS DATE)) AS blocked
        FROM rooms r WHERE r.hotel_id = ${hotelId}
      )
      SELECT /*+ MAX_EXECUTION_TIME(10000) */ COUNT(*) AS total,
        COALESCE(SUM(is_active), 0) AS active, COALESCE(SUM(occupied), 0) AS occupied,
        COALESCE(SUM(NOT occupied), 0) AS vacant,
        COALESCE(SUM(housekeeping_status = 'DIRTY'), 0) AS dirty,
        COALESCE(SUM(housekeeping_status = 'CLEANING'), 0) AS cleaning,
        COALESCE(SUM(housekeeping_status = 'INSPECTION'), 0) AS awaitingInspection,
        COALESCE(SUM(is_active AND physical_status = 'ACTIVE' AND housekeeping_status = 'READY' AND NOT occupied AND NOT blocked), 0) AS ready,
        COALESCE(SUM(physical_status = 'MAINTENANCE' OR blocked), 0) AS underMaintenance,
        COALESCE(SUM(physical_status = 'OUT_OF_SERVICE'), 0) AS outOfService FROM state`);
    return rows[0]!;
  }
  async operations(hotelId: bigint, from: Date, until: Date, today: string) {
    return this.db.$queryRaw<{ metric: string; value: DbNumber }[]>(Prisma.sql`
      SELECT /*+ MAX_EXECUTION_TIME(10000) */ 'activeHousekeepingTasks' AS metric, COUNT(*) AS value
        FROM housekeeping_tasks WHERE hotel_id = ${hotelId} AND status IN ('PENDING', 'IN_PROGRESS', 'AWAITING_INSPECTION')
      UNION ALL SELECT 'cleaningTasks', COUNT(*) FROM housekeeping_tasks WHERE hotel_id = ${hotelId} AND status = 'IN_PROGRESS'
      UNION ALL SELECT 'completedHousekeepingTasks', COUNT(DISTINCT task_id) FROM operations_audit_logs
        WHERE hotel_id = ${hotelId} AND action = 'TASK_COMPLETE' AND created_at >= ${from} AND created_at < ${until}
      UNION ALL SELECT 'inspectedHousekeepingTasks', COUNT(DISTINCT task_id) FROM operations_audit_logs
        WHERE hotel_id = ${hotelId} AND action = 'INSPECTION_PASSED' AND created_at >= ${from} AND created_at < ${until}
      UNION ALL SELECT 'openMaintenanceTickets', COUNT(*) FROM maintenance_tickets WHERE hotel_id = ${hotelId} AND status IN ('OPEN', 'ASSIGNED')
      UNION ALL SELECT 'inProgressMaintenanceTickets', COUNT(*) FROM maintenance_tickets WHERE hotel_id = ${hotelId} AND status = 'IN_PROGRESS'
      UNION ALL SELECT 'activeMaintenanceBlocks', COUNT(*) FROM maintenance_blocks
        WHERE hotel_id = ${hotelId} AND status IN ('ACTIVE', 'SCHEDULED') AND start_date <= CAST(${today} AS DATE)`);
  }

  private purchaseRows(
    hotelId: bigint,
    from: Date,
    until: Date,
    supplierId?: string,
    categoryId?: string,
  ) {
    return Prisma.sql`SELECT sr.id receipt_id,sr.receipt_date purchased_at,sr.supplier_id,
      COALESCE(s.name,'Mua trực tiếp / Chưa có NCC') supplier_name,
      ii.id item_id,ii.code sku,ii.name,ii.unit,c.id category_id,c.name category_name,sri.quantity,sri.line_total
      FROM stock_receipts sr JOIN stock_receipt_items sri ON sri.hotel_id=sr.hotel_id AND sri.receipt_id=sr.id
      JOIN inventory_items ii ON ii.hotel_id=sri.hotel_id AND ii.id=sri.item_id
      JOIN inventory_categories c ON c.hotel_id=ii.hotel_id AND c.id=ii.category_id
      LEFT JOIN suppliers s ON s.hotel_id=sr.hotel_id AND s.id=sr.supplier_id
      WHERE sr.hotel_id=${hotelId} AND sr.receipt_date>=${from} AND sr.receipt_date<${until}
      ${supplierId ? Prisma.sql`AND sr.supplier_id=${BigInt(supplierId)}` : Prisma.empty}
      ${categoryId ? Prisma.sql`AND ii.category_id=${BigInt(categoryId)}` : Prisma.empty}`;
  }
  async procurementSeries(
    hotelId: bigint,
    days: ReportDay[],
    supplierId?: string,
    categoryId?: string,
  ) {
    return this.db.$queryRaw<
      { date: string; totalExpense: Prisma.Decimal; receiptCount: DbNumber }[]
    >(Prisma.sql`
      WITH days AS (${dayTable(days)}), purchases AS (${this.purchaseRows(hotelId, days[0]!.from, days.at(-1)!.until, supplierId, categoryId)})
      SELECT d.date,COALESCE(SUM(p.line_total),0) totalExpense,COUNT(DISTINCT p.receipt_id) receiptCount
      FROM days d LEFT JOIN purchases p ON p.purchased_at>=d.starts AND p.purchased_at<d.ends GROUP BY d.date ORDER BY d.date`);
  }
  async procurementByCategory(
    hotelId: bigint,
    from: Date,
    until: Date,
    supplierId?: string,
    categoryId?: string,
  ) {
    return this.db.$queryRaw<
      {
        categoryId: DbNumber;
        categoryName: string;
        totalAmount: Prisma.Decimal;
        distinctItems: DbNumber;
      }[]
    >(Prisma.sql`
      WITH purchases AS (${this.purchaseRows(hotelId, from, until, supplierId, categoryId)})
      SELECT category_id categoryId,category_name categoryName,SUM(line_total) totalAmount,COUNT(DISTINCT item_id) distinctItems
      FROM purchases GROUP BY category_id,category_name ORDER BY totalAmount DESC`);
  }
  async procurementBySupplier(
    hotelId: bigint,
    from: Date,
    until: Date,
    categoryId?: string,
    supplierId?: string,
  ) {
    return this.db.$queryRaw<
      {
        supplierId: DbNumber | null;
        supplierName: string;
        receiptCount: DbNumber;
        totalAmount: Prisma.Decimal;
      }[]
    >(Prisma.sql`
      WITH purchases AS (${this.purchaseRows(hotelId, from, until, supplierId, categoryId)})
      SELECT supplier_id supplierId,supplier_name supplierName,COUNT(DISTINCT receipt_id) receiptCount,SUM(line_total) totalAmount
      FROM purchases GROUP BY supplier_id,supplier_name ORDER BY totalAmount DESC`);
  }
  async procurementTopItems(
    hotelId: bigint,
    from: Date,
    until: Date,
    supplierId?: string,
    categoryId?: string,
  ) {
    return this.db.$queryRaw<
      {
        itemId: DbNumber;
        sku: string;
        name: string;
        categoryName: string;
        unit: string;
        totalQuantity: Prisma.Decimal;
        totalAmount: Prisma.Decimal;
      }[]
    >(Prisma.sql`
      WITH purchases AS (${this.purchaseRows(hotelId, from, until, supplierId, categoryId)})
      SELECT item_id itemId,sku,name,category_name categoryName,unit,SUM(quantity) totalQuantity,SUM(line_total) totalAmount
      FROM purchases GROUP BY item_id,sku,name,category_name,unit ORDER BY totalAmount DESC,item_id LIMIT 10`);
  }
}
