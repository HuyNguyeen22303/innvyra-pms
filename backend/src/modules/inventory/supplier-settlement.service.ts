import { createHash } from 'node:crypto';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';
import { AppError } from '../../shared/errors/app-error.js';
import { operationsTransaction } from '../operations/operations.repository.js';
import { allowed } from '../operations/operations.shared.js';
import { reportDays } from '../reports/report.dates.js';
import type { InventoryScope } from './inventory.types.js';
import { supplierPaymentBody, type SupplierPaymentInput } from './supply-workflow.schema.js';

const financial = ['ADMIN', 'MANAGER', 'ACCOUNTANT'] as const;
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const money = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value).toFixed(2);
const fail = (code: string, message: string): never => {
  throw new AppError(409, code, message);
};

export class SupplierSettlementService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly tx?: Prisma.TransactionClient,
  ) {}

  private get db() {
    return this.tx ?? this.prisma;
  }

  private write<T>(hotelId: bigint, action: (service: SupplierSettlementService) => Promise<T>) {
    if (this.tx) return action(this);
    return operationsTransaction(this.prisma, hotelId, (tx) =>
      action(new SupplierSettlementService(this.prisma, tx)),
    );
  }

  private read<T>(action: (service: SupplierSettlementService) => Promise<T>) {
    if (this.tx) return action(this);
    return this.prisma.$transaction(
      (tx) => action(new SupplierSettlementService(this.prisma, tx)),
      { isolationLevel: 'RepeatableRead' },
    );
  }

  async settlement(scope: InventoryScope, receiptId: bigint) {
    allowed(scope, financial);
    return this.read(async (service) => {
      const receipt = await service.db.stockReceipt.findFirst({
        where: { hotelId: scope.hotelId, id: receiptId },
        include: {
          supplier: { select: { id: true, name: true } },
          supplierPayments: {
            include: {
              actor: { select: { id: true, fullName: true } },
              reversal: { include: { actor: { select: { id: true, fullName: true } } } },
            },
            orderBy: { id: 'asc' },
          },
        },
      });
      if (!receipt) throw new AppError(404, 'RECEIPT_NOT_FOUND', 'Receipt not found');
      const paid = receipt.supplierPayments.reduce(
        (sum, row) => (row.reversal ? sum : sum.add(row.amount)),
        new Prisma.Decimal(0),
      );
      return {
        receiptId,
        receiptNumber: receipt.receiptNumber,
        supplier: receipt.supplier,
        totalAmount: money(receipt.totalAmount),
        paymentTracking: receipt.paymentTracking,
        reconciledAt: receipt.reconciledAt,
        reconciliationReason: receipt.reconciliationReason,
        paidAmount: money(paid),
        outstandingAmount:
          receipt.paymentTracking === 'TRACKED' ? money(receipt.totalAmount.sub(paid)) : null,
        status:
          receipt.paymentTracking !== 'TRACKED'
            ? 'UNRECONCILED'
            : paid.equals(receipt.totalAmount)
              ? 'PAID'
              : paid.isZero()
                ? 'UNPAID'
                : 'PARTIAL',
        payments: receipt.supplierPayments.map((row) => ({
          id: row.id,
          amount: money(row.amount),
          paymentMethod: row.paymentMethod,
          paidAt: row.paidAt,
          referenceNumber: row.referenceNumber,
          notes: row.notes,
          actor: row.actor,
          reversal: row.reversal
            ? {
                reason: row.reversal.reason,
                reversedAt: row.reversal.reversedAt,
                actor: row.reversal.actor,
              }
            : null,
        })),
      };
    });
  }

  async pay(scope: InventoryScope, receiptId: bigint, raw: SupplierPaymentInput) {
    allowed(scope, financial);
    const input = supplierPaymentBody.parse(raw);
    return this.write(scope.hotelId, async (service) => {
      const requestHash = hash({
        receiptId: String(receiptId),
        actorId: String(scope.actorId),
        amount: money(input.amount),
        method: input.paymentMethod,
        paidAt: new Date(input.paidAt).toISOString(),
        reference: input.referenceNumber ?? null,
        notes: input.notes ?? null,
      });
      const previous = await service.db.supplierPayment.findUnique({
        where: { hotelId_requestKey: { hotelId: scope.hotelId, requestKey: input.requestKey } },
      });
      if (previous) {
        if (previous.requestHash !== requestHash)
          fail('IDEMPOTENCY_CONFLICT', 'Payment key was already used with different data');
        return service.settlement(scope, receiptId);
      }
      const receipt = await service.settlement(scope, receiptId);
      if (receipt.paymentTracking !== 'TRACKED')
        fail('RECEIPT_UNRECONCILED', 'Reconcile historical receipt payments first');
      if (new Date(input.paidAt).getTime() > Date.now())
        throw new AppError(422, 'PAYMENT_DATE_IN_FUTURE', 'Payment date cannot be in the future');
      if (new Prisma.Decimal(input.amount).greaterThan(receipt.outstandingAmount!))
        fail('SUPPLIER_PAYMENT_EXCEEDS_BALANCE', 'Payment exceeds the remaining balance');
      await service.db.supplierPayment.create({
        data: {
          hotelId: scope.hotelId,
          receiptId,
          actorId: scope.actorId,
          requestKey: input.requestKey,
          requestHash,
          amount: input.amount,
          paymentMethod: input.paymentMethod,
          paidAt: new Date(input.paidAt),
          referenceNumber: input.referenceNumber ?? null,
          notes: input.notes ?? null,
        },
      });
      return service.settlement(scope, receiptId);
    });
  }

  async reverse(scope: InventoryScope, paymentId: bigint, reason: string) {
    allowed(scope, financial);
    return this.write(scope.hotelId, async (service) => {
      const payment = await service.db.supplierPayment.findFirst({
        where: { hotelId: scope.hotelId, id: paymentId },
        include: { reversal: true },
      });
      if (!payment) throw new AppError(404, 'SUPPLIER_PAYMENT_NOT_FOUND', 'Payment not found');
      if (!payment.reversal)
        await service.db.supplierPaymentReversal.create({
          data: { hotelId: scope.hotelId, paymentId, actorId: scope.actorId, reason },
        });
      else if (payment.reversal.reason !== reason)
        fail('IDEMPOTENCY_CONFLICT', 'Payment was already reversed with a different reason');
      return service.settlement(scope, payment.receiptId);
    });
  }

  async reconcile(
    scope: InventoryScope,
    receiptId: bigint,
    reason: string,
    payment?: SupplierPaymentInput,
  ) {
    allowed(scope, financial);
    return this.write(scope.hotelId, async (service) => {
      const receipt = await service.settlement(scope, receiptId);
      if (receipt.paymentTracking === 'TRACKED')
        fail('RECEIPT_ALREADY_RECONCILED', 'Receipt was already reconciled');
      await service.db.stockReceipt.update({
        where: { hotelId: scope.hotelId, id: receiptId },
        data: {
          paymentTracking: 'TRACKED',
          reconciledAt: new Date(),
          reconciledById: scope.actorId,
          reconciliationReason: reason,
        },
      });
      if (payment) await service.pay(scope, receiptId, payment);
      return service.settlement(scope, receiptId);
    });
  }

  async supplierFinance(
    scope: InventoryScope,
    query: { startDate: string; endDate: string; page: number; limit: number },
  ) {
    allowed(scope, financial);
    return this.read(async (service) => {
      const hotel = await service.db.hotel.findUniqueOrThrow({
        where: { id: scope.hotelId },
        select: { timezone: true },
      });
      const days = reportDays(query.startDate, query.endDate, hotel.timezone, 366);
      const from = days[0]!.from,
        cutoff = new Date(Math.min(days.at(-1)!.until.getTime(), Date.now()));
      const rows = await service.db.$queryRaw<
        { paid: Prisma.Decimal; reversed: Prisma.Decimal }[]
      >(Prisma.sql`
        SELECT COALESCE((SELECT SUM(amount) FROM supplier_payments WHERE hotel_id=${scope.hotelId} AND paid_at>=${from} AND paid_at<${cutoff}),0) paid,
        COALESCE((SELECT SUM(p.amount) FROM supplier_payment_reversals r JOIN supplier_payments p ON p.hotel_id=r.hotel_id AND p.id=r.payment_id
          WHERE r.hotel_id=${scope.hotelId} AND r.reversed_at>=${from} AND r.reversed_at<${cutoff}),0) reversed`);
      const balanceCte = Prisma.sql`WITH balances AS (
        SELECT s.id,s.receipt_number,s.receipt_date,s.total_amount,s.payment_tracking,sp.name supplier_name,
          s.total_amount-COALESCE((SELECT SUM(p.amount) FROM supplier_payments p WHERE p.hotel_id=s.hotel_id AND p.receipt_id=s.id AND p.paid_at<${cutoff}
            AND NOT EXISTS(SELECT 1 FROM supplier_payment_reversals r WHERE r.hotel_id=p.hotel_id AND r.payment_id=p.id AND r.reversed_at<${cutoff})),0) outstanding
        FROM stock_receipts s LEFT JOIN suppliers sp ON sp.hotel_id=s.hotel_id AND sp.id=s.supplier_id
        WHERE s.hotel_id=${scope.hotelId} AND s.receipt_date<${cutoff})`;
      const balances = await service.db.$queryRaw<
        {
          outstanding: Prisma.Decimal;
          unknownValue: Prisma.Decimal;
          unknownCount: bigint;
          count: bigint;
        }[]
      >(Prisma.sql`${balanceCte}
        SELECT COALESCE(SUM(CASE WHEN payment_tracking='TRACKED' THEN outstanding ELSE 0 END),0) outstanding,
        COALESCE(SUM(CASE WHEN payment_tracking<>'TRACKED' THEN total_amount ELSE 0 END),0) unknownValue,
        SUM(payment_tracking<>'TRACKED') unknownCount, SUM(payment_tracking<>'TRACKED' OR outstanding>0) count FROM balances`);
      const items = await service.db.$queryRaw<
        {
          id: bigint;
          receipt_number: string;
          receipt_date: Date;
          total_amount: Prisma.Decimal;
          payment_tracking: string;
          supplier_name: string | null;
          outstanding: Prisma.Decimal;
        }[]
      >(Prisma.sql`${balanceCte}
        SELECT * FROM balances WHERE payment_tracking<>'TRACKED' OR outstanding>0 ORDER BY receipt_date DESC,id DESC LIMIT ${query.limit} OFFSET ${(query.page - 1) * query.limit}`);
      const paid = rows[0]!.paid,
        reversed = rows[0]!.reversed;
      return {
        timezone: hotel.timezone,
        startDate: query.startDate,
        endDate: query.endDate,
        cutoffExclusive: cutoff.toISOString(),
        paidOut: money(paid),
        reversedAmount: money(reversed),
        netPaidOut: money(new Prisma.Decimal(paid).sub(reversed)),
        outstandingAmount: money(balances[0]!.outstanding),
        unreconciledValue: money(balances[0]!.unknownValue),
        unreconciledCount: Number(balances[0]!.unknownCount ?? 0),
        items: items.map((row) => ({
          id: String(row.id),
          receiptNumber: row.receipt_number,
          receiptDate: row.receipt_date,
          supplierName: row.supplier_name,
          totalAmount: money(row.total_amount),
          outstandingAmount: row.payment_tracking === 'TRACKED' ? money(row.outstanding) : null,
          paymentTracking: row.payment_tracking,
        })),
        pagination: {
          total: Number(balances[0]!.count ?? 0),
          page: query.page,
          limit: query.limit,
        },
      };
    });
  }
}
