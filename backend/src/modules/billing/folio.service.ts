import { createHash } from 'node:crypto';
import type { Folio, Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../shared/errors/app-error.js';
import { pageResult } from '../../shared/validation/room-input.js';
import { billingIdempotent, canonicalJson } from './billing.idempotency.js';
import { folioDto, itemDto, paymentDto } from './billing.mapper.js';
import { Money, balanceDto, calculateBalance, checkedAmount, roomCharge } from './billing.money.js';
import {
  adjustmentBody,
  paymentBody,
  refundBody,
  terminalSettlementBody,
} from './billing.schema.js';
import type {
  AdjustmentInput,
  BillingOperations,
  BillingRepository,
  BillingScope,
  LedgerQuery,
  PaymentInput,
  RefundInput,
  TerminalSettlementInput,
} from './billing.types.js';

const hash = (value: string) => createHash('sha256').update(value).digest('hex');

export function assertFolioOpen(folio: Folio) {
  if (folio.status !== 'OPEN') throw new AppError(409, 'FOLIO_NOT_OPEN', 'Folio is closed');
  if (folio.currency !== 'VND')
    throw new AppError(409, 'UNSUPPORTED_CURRENCY', 'Only VND is supported');
}

export class FolioService {
  constructor(private readonly repository: BillingRepository) {}

  private async requireFolio(repository: BillingOperations, scope: BillingScope, id: bigint) {
    const folio = await repository.folio(scope.hotelId, id);
    if (!folio) throw new AppError(404, 'FOLIO_NOT_FOUND', 'Folio not found');
    return folio;
  }

  private async balance(repository: BillingOperations, scope: BillingScope, id: bigint) {
    const ledger = await repository.ledger(scope.hotelId, id);
    return calculateBalance(ledger.items, ledger.payments);
  }

  private async idempotent<T extends Prisma.InputJsonObject>(
    repository: BillingOperations,
    scope: BillingScope,
    key: string,
    operation: string,
    target: bigint,
    input: unknown,
    action: () => Promise<T>,
  ): Promise<T> {
    return billingIdempotent(repository, scope, key, operation, target, input, action);
  }

  async openFolio(scope: BillingScope, reservationId: bigint) {
    return this.repository.write(scope.hotelId, async (r) => {
      const existing = await r.reservationFolio(scope.hotelId, reservationId);
      if (existing) return folioDto(existing, await this.balance(r, scope, existing.id));
      const reservation = await r.reservation(scope.hotelId, reservationId);
      if (!reservation) throw new AppError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found');
      if (
        ![
          'CONFIRMED',
          'CHECKED_IN',
          'PARTIALLY_CHECKED_IN',
          'CHECKED_OUT',
          'CANCELLED',
          'NO_SHOW',
        ].includes(reservation.status)
      )
        throw new AppError(
          409,
          'RESERVATION_NOT_BILLABLE',
          'Cannot open a folio for this reservation status',
        );
      if (reservation.currency !== 'VND')
        throw new AppError(409, 'UNSUPPORTED_CURRENCY', 'Only VND is supported');
      // Terminal reservations have no presumed stay charge. Any retained fee is reviewed explicitly.
      if (['CANCELLED', 'NO_SHOW'].includes(reservation.status)) {
        const folio = await r.createFolio(scope.hotelId, reservationId);
        await r.audit(scope, 'FOLIO_OPENED', folio.id);
        return folioDto(folio, await this.balance(r, scope, folio.id));
      }
      const expectedNights =
        (reservation.checkOutDate.getTime() - reservation.checkInDate.getTime()) / 86400000;
      if (
        !reservation.rooms.length ||
        !Number.isInteger(expectedNights) ||
        expectedNights <= 0 ||
        reservation.rooms.some(
          (room) =>
            room.nights.length !== expectedNights ||
            room.nights.some(
              (night, index) =>
                night.stayDate.getTime() !== reservation.checkInDate.getTime() + index * 86400000,
            ),
        )
      )
        throw new AppError(
          409,
          'ROOM_SNAPSHOTS_MISSING',
          'Reservation price snapshots are missing',
        );
      const folio = await r.createFolio(scope.hotelId, reservationId);
      await r.createItems(
        reservation.rooms.flatMap((room) =>
          room.nights.map((night) => ({
            hotelId: scope.hotelId,
            folioId: folio.id,
            entryType: 'DEBIT',
            sourceType: 'ROOM_NIGHT',
            sourceId: night.id,
            roomNightId: night.id,
            amount: roomCharge(night.nightlyRate),
            description: `Reservation room ${room.id}, ${night.stayDate.toISOString().slice(0, 10)}`,
            createdBy: scope.actorId,
          })),
        ),
      );
      await r.audit(scope, 'FOLIO_OPENED', folio.id);
      return folioDto(folio, await this.balance(r, scope, folio.id));
    });
  }

  async getFolio(scope: BillingScope, id: bigint, byReservation = false) {
    return this.repository.snapshot(async (r) => {
      const folio = byReservation
        ? await r.reservationFolio(scope.hotelId, id)
        : await r.folio(scope.hotelId, id);
      if (!folio)
        throw new AppError(404, 'FOLIO_NOT_FOUND', 'Folio not found; GET never opens a folio');
      return folioDto(folio, await this.balance(r, scope, folio.id));
    });
  }

  async folioSummaries(scope: BillingScope, reservationIds: string[]) {
    return this.repository.snapshot(async (r) => {
      const folios = await r.reservationFolios(scope.hotelId, reservationIds.map(BigInt));
      const ledgers = await r.ledgers(
        scope.hotelId,
        folios.map(({ id }) => id),
      );
      return {
        items: folios.map((folio) => {
          const ledger = ledgers.get(folio.id)!;
          return {
            reservationId: folio.reservationId.toString(),
            folioId: folio.id.toString(),
            status: folio.status,
            closedAt: folio.closedAt,
            outstandingBalance: calculateBalance(
              ledger.items,
              ledger.payments,
            ).outstandingBalance.toFixed(2),
          };
        }),
      };
    });
  }

  async listItems(scope: BillingScope, id: bigint, query: LedgerQuery) {
    return this.repository.snapshot(async (r) => {
      await this.requireFolio(r, scope, id);
      const result = await r.items(scope.hotelId, id, query);
      return pageResult(result.items.map(itemDto), result.total, query);
    });
  }

  async adjust(scope: BillingScope, id: bigint, raw: AdjustmentInput, key: string) {
    const input = adjustmentBody.parse(raw);
    return this.repository.write(scope.hotelId, async (r) => {
      const folio = await this.requireFolio(r, scope, id);
      return this.idempotent(r, scope, key, 'ADJUSTMENT', id, input, async () => {
        assertFolioOpen(folio);
        const balance = await this.balance(r, scope, id);
        if (input.entryType === 'CREDIT' && new Money(input.amount).gt(balance.outstandingBalance))
          throw new AppError(
            409,
            'INSUFFICIENT_OUTSTANDING_BALANCE',
            'Credit must not create a negative balance; record an approved refund first if needed',
          );
        if (input.relatedItemId && !(await r.item(scope.hotelId, id, BigInt(input.relatedItemId))))
          throw new AppError(404, 'FOLIO_ITEM_NOT_FOUND', 'Related folio item not found');
        const item = await r.createItem({
          hotelId: scope.hotelId,
          folioId: id,
          entryType: input.entryType,
          sourceType: 'MANUAL_ADJUSTMENT',
          amount: input.amount,
          description: input.reason,
          relatedItemId: input.relatedItemId ? BigInt(input.relatedItemId) : null,
          createdBy: scope.actorId,
        });
        await r.audit(scope, 'FOLIO_ADJUSTED', item.id, input.reason);
        return itemDto(item);
      });
    });
  }

  async closeFolio(scope: BillingScope, id: bigint) {
    return this.repository.write(scope.hotelId, async (r) => {
      const folio = await this.requireFolio(r, scope, id);
      const balance = await this.balance(r, scope, id);
      if (folio.status === 'CLOSED') return folioDto(folio, balance);
      assertFolioOpen(folio);
      if (!balance.outstandingBalance.isZero())
        throw new AppError(409, 'FOLIO_UNSETTLED', 'Folio balance must be exactly zero');
      if (
        (await r.pendingOrders(scope.hotelId, folio.reservationId)) ||
        (await r.pendingPayments(scope.hotelId, id))
      )
        throw new AppError(
          409,
          'FOLIO_PENDING_ACTIVITY',
          'Resolve pending orders and payments before closing',
        );
      const reservation = await r.reservation(scope.hotelId, folio.reservationId);
      if (
        !reservation ||
        !(
          (['CANCELLED', 'NO_SHOW'].includes(reservation.status) &&
            reservation.rooms.every((room) => !room.stay || room.stay.status === 'CHECKED_OUT')) ||
          (reservation.status === 'CHECKED_OUT' &&
            reservation.rooms.every((room) => room.stay?.status === 'CHECKED_OUT'))
        )
      )
        throw new AppError(
          409,
          'STAYS_NOT_FINISHED',
          'All stays must end; reservation must be checked out, cancelled or no-show',
        );
      const closed = await r.closeFolio(scope.hotelId, id);
      await r.audit(scope, 'FOLIO_CLOSED', id);
      return folioDto(closed, balance);
    });
  }

  private async terminalSettlementState(r: BillingOperations, scope: BillingScope, id: bigint) {
    const folio = await this.requireFolio(r, scope, id);
    assertFolioOpen(folio);
    const reservation = await r.reservation(scope.hotelId, folio.reservationId);
    if (!reservation || !['CANCELLED', 'NO_SHOW'].includes(reservation.status))
      throw new AppError(
        409,
        'RESERVATION_NOT_TERMINAL',
        'Chỉ quyết toán đơn đã hủy hoặc không đến',
      );
    const balance = await this.balance(r, scope, id);
    const pendingOrders = await r.pendingOrders(scope.hotelId, folio.reservationId);
    const pendingPayments = await r.pendingPayments(scope.hotelId, id);
    const activeStays = reservation.rooms.filter(
      (room) => room.stay && room.stay.status !== 'CHECKED_OUT',
    ).length;
    const revision = hash(
      canonicalJson({
        folioId: id.toString(),
        status: reservation.status,
        balance: balanceDto(balance),
        pendingOrders,
        pendingPayments,
        activeStays,
        ledger: await r.settlementRevision(scope.hotelId, id),
      }),
    );
    return { folio, reservation, balance, pendingOrders, pendingPayments, activeStays, revision };
  }

  async getTerminalSettlement(scope: BillingScope, id: bigint) {
    return this.repository.snapshot(async (r) => {
      const state = await this.terminalSettlementState(r, scope, id);
      return {
        folio: folioDto(state.folio, state.balance),
        reservationStatus: state.reservation.status,
        revision: state.revision,
        pendingOrders: state.pendingOrders,
        pendingPayments: state.pendingPayments,
        activeStays: state.activeStays,
      };
    });
  }

  async settleTerminalFolio(
    scope: BillingScope,
    id: bigint,
    raw: TerminalSettlementInput,
    key: string,
  ) {
    const input = terminalSettlementBody.parse(raw);
    return this.repository.write(scope.hotelId, async (r) => {
      await this.requireFolio(r, scope, id);
      return this.idempotent(r, scope, key, 'TERMINAL_SETTLEMENT', id, input, async () => {
        const state = await this.terminalSettlementState(r, scope, id);
        if (state.revision !== input.expectedRevision)
          throw new AppError(
            409,
            'SETTLEMENT_STALE',
            'Sổ đã thay đổi. Tải lại đối soát và kiểm tra trước khi xác nhận',
          );
        if (state.activeStays)
          throw new AppError(409, 'STAYS_NOT_FINISHED', 'Vẫn còn khách đang lưu trú');
        if (state.pendingOrders || state.pendingPayments)
          throw new AppError(
            409,
            'FOLIO_PENDING_ACTIVITY',
            'Xử lý dịch vụ và thanh toán đang chờ trước khi quyết toán',
          );
        const finalCharge = new Money(input.finalChargeAmount);
        const difference = finalCharge.sub(state.balance.netCharges);
        if (!difference.isZero()) {
          await r.createItem({
            hotelId: scope.hotelId,
            folioId: id,
            entryType: difference.isNegative() ? 'CREDIT' : 'DEBIT',
            sourceType: 'MANUAL_ADJUSTMENT',
            amount: checkedAmount(difference.abs()),
            description:
              `Quyết toán ${state.reservation.status}; tổng phí ${finalCharge.toFixed(2)} VND. ${input.reason}`.slice(
                0,
                2000,
              ),
            createdBy: scope.actorId,
          });
        }
        await r.audit(scope, 'TERMINAL_FOLIO_SETTLED', id, input.reason);
        const balance = await this.balance(r, scope, id);
        let folio = state.folio;
        if (balance.outstandingBalance.isZero()) {
          folio = await r.closeFolio(scope.hotelId, id);
          await r.audit(scope, 'FOLIO_CLOSED', id);
        }
        return folioDto(folio, balance);
      });
    });
  }

  async recordPayment(scope: BillingScope, id: bigint, raw: PaymentInput, key: string) {
    const input = paymentBody.parse(raw);
    return this.repository.write(scope.hotelId, async (r) => {
      const folio = await this.requireFolio(r, scope, id);
      return this.idempotent(
        r,
        scope,
        key,
        'PAYMENT',
        id,
        { ...input, referenceNumber: input.referenceNumber ?? null },
        async () => {
          assertFolioOpen(folio);
          if (input.paymentType === 'DEPOSIT') {
            const reservation = await r.reservation(scope.hotelId, folio.reservationId);
            if (
              !reservation ||
              !['CONFIRMED', 'PARTIALLY_CHECKED_IN', 'CHECKED_IN'].includes(reservation.status)
            )
              throw new AppError(
                409,
                'DEPOSIT_NOT_ALLOWED',
                'Deposits require a confirmed reservation or active stay',
              );
          }
          if (await r.pendingPayments(scope.hotelId, id))
            throw new AppError(409, 'FOLIO_PENDING_ACTIVITY', 'Resolve pending payments first');
          const balance = await this.balance(r, scope, id);
          if (new Money(input.amount).gt(balance.outstandingBalance))
            throw new AppError(
              409,
              'INSUFFICIENT_OUTSTANDING_BALANCE',
              'Payment exceeds outstanding balance',
            );
          const payment = await r.createPayment({
            hotelId: scope.hotelId,
            folioId: id,
            paymentType: input.paymentType,
            paymentMethod: input.paymentMethod,
            amount: input.amount,
            status: 'CONFIRMED',
            referenceNumber: input.referenceNumber ?? null,
            processedBy: scope.actorId,
          });
          await r.audit(scope, `${input.paymentType}_RECORDED`, payment.id);
          return paymentDto(payment);
        },
      );
    });
  }

  async listPayments(scope: BillingScope, id: bigint, query: LedgerQuery) {
    return this.repository.snapshot(async (r) => {
      await this.requireFolio(r, scope, id);
      const result = await r.payments(scope.hotelId, id, query);
      return pageResult(
        result.items.map((payment) => ({
          ...paymentDto(payment),
          refundableAmount:
            payment.status === 'CONFIRMED' && payment.paymentType !== 'REFUND'
              ? Money.max(
                  0,
                  new Money(payment.amount).sub(
                    payment.refunds.reduce((sum, refund) => sum.add(refund.amount), new Money(0)),
                  ),
                ).toFixed(2)
              : '0.00',
        })),
        result.total,
        query,
      );
    });
  }

  async refund(scope: BillingScope, id: bigint, raw: RefundInput, key: string) {
    const input = refundBody.parse(raw);
    return this.repository.write(scope.hotelId, async (r) => {
      const payment = await r.payment(scope.hotelId, id);
      if (!payment) throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');
      return this.idempotent(
        r,
        scope,
        key,
        'REFUND',
        id,
        { ...input, referenceNumber: input.referenceNumber ?? null },
        async () => {
          const folio = await this.requireFolio(r, scope, payment.folioId);
          assertFolioOpen(folio);
          if (payment.status !== 'CONFIRMED' || payment.paymentType === 'REFUND')
            throw new AppError(
              409,
              'REFUND_NOT_ALLOWED',
              'Only confirmed receipts can be refunded',
            );
          if (payment.paymentMethod === 'BANK_TRANSFER' && !input.referenceNumber)
            throw new AppError(
              422,
              'REFUND_REFERENCE_REQUIRED',
              'Bank refunds require the actual outgoing transfer reference',
            );
          if (await r.pendingPayments(scope.hotelId, folio.id))
            throw new AppError(409, 'FOLIO_PENDING_ACTIVITY', 'Resolve pending payments first');
          const refunded = await r.refunds(scope.hotelId, id);
          const available = new Money(payment.amount).sub(refunded._sum.amount ?? 0);
          if (available.isZero())
            throw new AppError(409, 'PAYMENT_ALREADY_REFUNDED', 'Payment has been fully refunded');
          if (new Money(input.amount).gt(available))
            throw new AppError(
              409,
              'REFUND_AMOUNT_EXCEEDED',
              'Refund exceeds the unrefunded receipt amount',
            );
          const balance = await this.balance(r, scope, folio.id);
          const reservation = await r.reservation(scope.hotelId, folio.reservationId);
          if (
            reservation &&
            ['CANCELLED', 'NO_SHOW'].includes(reservation.status) &&
            (await r.settlementRevision(scope.hotelId, folio.id)).lastSettlement !== null &&
            new Money(input.amount).gt(Money.max(0, balance.outstandingBalance.neg()))
          )
            throw new AppError(
              409,
              'REFUND_EXCEEDS_SETTLEMENT',
              'Quyết toán tổng phí trước; số tiền hoàn không được vượt phần dư cần trả khách',
            );
          if (new Money(input.amount).gt(balance.netPaid))
            throw new AppError(409, 'REFUND_NOT_ALLOWED', 'Refund exceeds net money received');
          const refund = await r.createPayment({
            hotelId: scope.hotelId,
            folioId: folio.id,
            paymentType: 'REFUND',
            paymentMethod: payment.paymentMethod,
            amount: input.amount,
            status: 'CONFIRMED',
            referenceNumber: input.referenceNumber ?? null,
            originalPaymentId: id,
            reason: input.reason,
            processedBy: scope.actorId,
          });
          await r.audit(scope, 'REFUND_RECORDED', refund.id, input.reason);
          return paymentDto(refund);
        },
      );
    });
  }
}
