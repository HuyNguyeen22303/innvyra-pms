import type { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../shared/errors/app-error.js';
import { pageResult } from '../../shared/validation/room-input.js';
import { orderDto } from './billing.mapper.js';
import { Money, checkedAmount } from './billing.money.js';
import { createOrderBody, reasonInput } from './billing.schema.js';
import type {
  BillingRepository,
  BillingScope,
  CreateOrderInput,
  OrderQuery,
} from './billing.types.js';
import { assertFolioOpen } from './folio.service.js';

export class ServiceOrderService {
  constructor(private readonly repository: BillingRepository) {}

  async listOrders(scope: BillingScope, query: OrderQuery) {
    return this.repository.snapshot(async (r) => {
      const result = await r.orders(scope.hotelId, query, {
        // Guest-name lookup is a front-desk capability; accountants may still
        // search by request/booking code or room number.
        matchGuestName: scope.role !== 'ACCOUNTANT',
      });
      return pageResult(result.items.map(orderDto), result.total, query);
    });
  }

  async getOrder(scope: BillingScope, id: bigint) {
    return this.repository.snapshot(async (r) => {
      const row = await r.order(scope.hotelId, id);
      if (!row) throw new AppError(404, 'SERVICE_ORDER_NOT_FOUND', 'Service order not found');
      return orderDto(row);
    });
  }

  async createOrder(scope: BillingScope, raw: CreateOrderInput) {
    const input = createOrderBody.parse(raw);
    return this.repository.write(scope.hotelId, async (r) => {
      const reservation = await r.reservation(scope.hotelId, BigInt(input.reservationId));
      if (!reservation) throw new AppError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found');
      const folio = await r.reservationFolio(scope.hotelId, reservation.id);
      if (folio) assertFolioOpen(folio);
      if (!['CHECKED_IN', 'PARTIALLY_CHECKED_IN'].includes(reservation.status))
        throw new AppError(409, 'SERVICE_NOT_ALLOWED', 'Services require an active stay');
      if (input.stayId) {
        const stay = await r.stay(scope.hotelId, BigInt(input.stayId));
        if (!stay || stay.reservationRoom.reservationId !== reservation.id)
          throw new AppError(404, 'STAY_NOT_FOUND', 'Stay not found for this reservation');
        if (stay.status !== 'CHECKED_IN' || !stay.occupancy)
          throw new AppError(409, 'SERVICE_NOT_ALLOWED', 'Services require an active stay');
      } else if (!reservation.rooms.some((room) => room.stay?.status === 'CHECKED_IN'))
        throw new AppError(409, 'SERVICE_NOT_ALLOWED', 'Services require an active stay');

      // Batch lookup all requested services in a single query instead of N+1 queries.
      const uniqueServiceIds = [...new Set(input.items.map((line) => BigInt(line.serviceId)))];
      const services = await r.servicesByIds(scope.hotelId, uniqueServiceIds);
      const serviceMap = new Map(services.map((service) => [service.id, service]));

      const items: Prisma.ServiceOrderItemUncheckedCreateWithoutOrderInput[] = [];
      for (const line of input.items) {
        const service = serviceMap.get(BigInt(line.serviceId));
        if (!service) throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service not found');
        if (!service.isActive) throw new AppError(409, 'SERVICE_INACTIVE', 'Service is inactive');
        const price = checkedAmount(new Money(service.price));
        if (!price.isInteger())
          throw new AppError(409, 'INVALID_SERVICE_PRICE', 'Service price must be whole VND');
        items.push({
          serviceId: service.id,
          nameSnapshot: service.name,
          unitSnapshot: service.unit,
          quantity: line.quantity,
          unitPriceSnapshot: price,
          lineTotal: checkedAmount(price.mul(line.quantity)),
        });
      }
      const row = await r.createOrder({
        hotelId: scope.hotelId,
        reservationId: reservation.id,
        stayId: input.stayId ? BigInt(input.stayId) : null,
        notes: input.notes ?? null,
        createdBy: scope.actorId,
        items: { create: items },
      });
      await r.audit(scope, 'ORDER_REQUESTED', row.id);
      return orderDto(row);
    });
  }

  async completeOrder(scope: BillingScope, id: bigint) {
    return this.repository.write(scope.hotelId, async (r) => {
      const order = await r.order(scope.hotelId, id);
      if (!order) throw new AppError(404, 'SERVICE_ORDER_NOT_FOUND', 'Service order not found');
      if (order.status === 'COMPLETED') return orderDto(order);
      if (order.status !== 'REQUESTED')
        throw new AppError(409, 'INVALID_ORDER_STATUS', 'Only requested orders can be completed');
      const folio = await r.reservationFolio(scope.hotelId, order.reservationId);
      if (!folio)
        throw new AppError(
          409,
          'FOLIO_NOT_OPEN',
          'Open the reservation folio before completing services',
        );
      assertFolioOpen(folio);
      await r.createItems(
        order.items.map((item) => ({
          hotelId: scope.hotelId,
          folioId: folio.id,
          entryType: 'DEBIT',
          sourceType: 'SERVICE_ORDER_ITEM',
          sourceId: item.id,
          serviceOrderItemId: item.id,
          amount: item.lineTotal,
          description: `${item.nameSnapshot} (${item.quantity} ${item.unitSnapshot})`,
          createdBy: scope.actorId,
        })),
      );
      const row = await r.updateOrder(scope.hotelId, id, {
        status: 'COMPLETED',
        completedBy: scope.actorId,
        completedAt: new Date(),
      });
      await r.audit(scope, 'ORDER_COMPLETED', id);
      return orderDto(row);
    });
  }

  async cancelOrder(scope: BillingScope, id: bigint, rawReason: string) {
    const reason = reasonInput.parse(rawReason);
    return this.repository.write(scope.hotelId, async (r) => {
      const row = await r.order(scope.hotelId, id);
      if (!row) throw new AppError(404, 'SERVICE_ORDER_NOT_FOUND', 'Service order not found');
      if (row.status !== 'REQUESTED')
        throw new AppError(409, 'INVALID_ORDER_STATUS', 'Only requested orders can be cancelled');
      const result = await r.updateOrder(scope.hotelId, id, {
        status: 'CANCELLED',
        cancelledBy: scope.actorId,
        cancelledAt: new Date(),
        cancellationReason: reason,
      });
      await r.audit(scope, 'ORDER_CANCELLED', id, reason);
      return orderDto(result);
    });
  }
}
