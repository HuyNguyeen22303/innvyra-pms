import { AppError } from '../../shared/errors/app-error.js';
import {
  billingPermissions,
  type AdjustmentInput,
  type BillingPermission,
  type BillingRepository,
  type BillingScope,
  type CreateOrderInput,
  type CreateServiceInput,
  type LedgerQuery,
  type OrderQuery,
  type PaymentInput,
  type RefundInput,
  type ServiceQuery,
  type TerminalSettlementInput,
  type UpdateServiceInput,
} from './billing.types.js';
import { FolioService } from './folio.service.js';
import { ServiceCatalogService } from './service-catalog.service.js';
import { ServiceOrderService } from './service-order.service.js';

export { canonicalJson } from './billing.idempotency.js';

export class BillingService {
  private readonly catalog: ServiceCatalogService;
  private readonly orders: ServiceOrderService;
  private readonly folios: FolioService;

  constructor(repository: BillingRepository) {
    this.catalog = new ServiceCatalogService(repository);
    this.orders = new ServiceOrderService(repository);
    this.folios = new FolioService(repository);
  }

  private authorize(scope: BillingScope, permission: BillingPermission) {
    if (!(billingPermissions[permission] as readonly string[]).includes(scope.role))
      throw new AppError(403, 'FORBIDDEN', 'Forbidden');
  }

  async listServices(scope: BillingScope, query: ServiceQuery) {
    this.authorize(scope, 'read');
    return this.catalog.listServices(scope, query);
  }

  async getService(scope: BillingScope, id: bigint) {
    this.authorize(scope, 'read');
    return this.catalog.getService(scope, id);
  }

  async createService(scope: BillingScope, raw: CreateServiceInput) {
    this.authorize(scope, 'catalog');
    return this.catalog.createService(scope, raw);
  }

  async updateService(scope: BillingScope, id: bigint, raw: UpdateServiceInput) {
    this.authorize(scope, 'catalog');
    return this.catalog.updateService(scope, id, raw);
  }

  async listOrders(scope: BillingScope, query: OrderQuery) {
    this.authorize(scope, 'read');
    return this.orders.listOrders(scope, query);
  }

  async getOrder(scope: BillingScope, id: bigint) {
    this.authorize(scope, 'read');
    return this.orders.getOrder(scope, id);
  }

  async createOrder(scope: BillingScope, raw: CreateOrderInput) {
    this.authorize(scope, 'orders');
    return this.orders.createOrder(scope, raw);
  }

  async completeOrder(scope: BillingScope, id: bigint) {
    this.authorize(scope, 'orders');
    return this.orders.completeOrder(scope, id);
  }

  async cancelOrder(scope: BillingScope, id: bigint, rawReason: string) {
    this.authorize(scope, 'orders');
    return this.orders.cancelOrder(scope, id, rawReason);
  }

  async openFolio(scope: BillingScope, reservationId: bigint) {
    this.authorize(scope, 'pay');
    return this.folios.openFolio(scope, reservationId);
  }

  async getFolio(scope: BillingScope, id: bigint, byReservation = false) {
    this.authorize(scope, 'read');
    return this.folios.getFolio(scope, id, byReservation);
  }

  async folioSummaries(scope: BillingScope, reservationIds: string[]) {
    this.authorize(scope, 'read');
    return this.folios.folioSummaries(scope, reservationIds);
  }

  async listItems(scope: BillingScope, id: bigint, query: LedgerQuery) {
    this.authorize(scope, 'read');
    return this.folios.listItems(scope, id, query);
  }

  async adjust(scope: BillingScope, id: bigint, raw: AdjustmentInput, key: string) {
    this.authorize(scope, 'settle');
    return this.folios.adjust(scope, id, raw, key);
  }

  async closeFolio(scope: BillingScope, id: bigint) {
    this.authorize(scope, 'settle');
    return this.folios.closeFolio(scope, id);
  }

  async getTerminalSettlement(scope: BillingScope, id: bigint) {
    this.authorize(scope, 'read');
    return this.folios.getTerminalSettlement(scope, id);
  }

  async settleTerminalFolio(
    scope: BillingScope,
    id: bigint,
    raw: TerminalSettlementInput,
    key: string,
  ) {
    this.authorize(scope, 'settle');
    return this.folios.settleTerminalFolio(scope, id, raw, key);
  }

  async recordPayment(scope: BillingScope, id: bigint, raw: PaymentInput, key: string) {
    this.authorize(scope, 'pay');
    return this.folios.recordPayment(scope, id, raw, key);
  }

  async listPayments(scope: BillingScope, id: bigint, query: LedgerQuery) {
    this.authorize(scope, 'read');
    return this.folios.listPayments(scope, id, query);
  }

  async refund(scope: BillingScope, id: bigint, raw: RefundInput, key: string) {
    this.authorize(scope, 'settle');
    return this.folios.refund(scope, id, raw, key);
  }
}
