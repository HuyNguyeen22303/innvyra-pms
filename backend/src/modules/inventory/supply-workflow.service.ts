import type {
  HousekeepingTask,
  Prisma,
  PrismaClient,
} from '../../generated/prisma/client.js';
import { HousekeepingMaterialsService } from './housekeeping-materials.service.js';
import type { InventoryScope } from './inventory.types.js';
import { SupplierSettlementService } from './supplier-settlement.service.js';
import type { CompleteMaterialsInput, SupplierPaymentInput } from './supply-workflow.schema.js';

export class SupplyWorkflow {
  private readonly materials: HousekeepingMaterialsService;
  private readonly settlementService: SupplierSettlementService;

  constructor(prisma: PrismaClient, tx?: Prisma.TransactionClient) {
    this.materials = new HousekeepingMaterialsService(prisma, tx);
    this.settlementService = new SupplierSettlementService(prisma, tx);
  }

  presets(scope: InventoryScope, roomTypeId: bigint) {
    return this.materials.presets(scope, roomTypeId);
  }

  setPresets(
    scope: InventoryScope,
    roomTypeId: bigint,
    materials: { itemId: string; quantity: string; usageBasis?: 'PER_GUEST' | 'PER_ROOM' }[],
  ) {
    return this.materials.setPresets(scope, roomTypeId, materials);
  }

  taskMaterials(scope: InventoryScope, taskId: bigint) {
    return this.materials.taskMaterials(scope, taskId);
  }

  replayCompletion(scope: InventoryScope, task: HousekeepingTask, input: CompleteMaterialsInput) {
    return this.materials.replayCompletion(scope, task, input);
  }

  recordCompletion(scope: InventoryScope, task: HousekeepingTask, raw: CompleteMaterialsInput) {
    return this.materials.recordCompletion(scope, task, raw);
  }

  settlement(scope: InventoryScope, receiptId: bigint) {
    return this.settlementService.settlement(scope, receiptId);
  }

  pay(scope: InventoryScope, receiptId: bigint, raw: SupplierPaymentInput) {
    return this.settlementService.pay(scope, receiptId, raw);
  }

  reverse(scope: InventoryScope, paymentId: bigint, reason: string) {
    return this.settlementService.reverse(scope, paymentId, reason);
  }

  reconcile(
    scope: InventoryScope,
    receiptId: bigint,
    reason: string,
    payment?: SupplierPaymentInput,
  ) {
    return this.settlementService.reconcile(scope, receiptId, reason, payment);
  }

  supplierFinance(
    scope: InventoryScope,
    query: { startDate: string; endDate: string; page: number; limit: number },
  ) {
    return this.settlementService.supplierFinance(scope, query);
  }
}
