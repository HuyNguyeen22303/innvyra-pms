import { createHash } from 'node:crypto';
import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../shared/errors/app-error.js';
import { pageResult } from '../../shared/validation/room-input.js';
import { postStockIssue } from './inventory-posting.js';
import { stockDocumentDate } from './inventory.dates.js';
import {
  adjustmentView,
  issueView,
  itemView,
  movementView,
  receiptView,
  type CreateAdjustmentInput,
  type CreateIssueInput,
  type CreateReceiptInput,
  type InventoryRepository,
  type InventoryScope,
  type IssueQuery,
  type LowStockQuery,
  type MovementQuery,
  type ReceiptQuery,
} from './inventory.types.js';

const maximumInventoryAmount = new Prisma.Decimal('999999999999.99');

function requireInventoryRange(value: Prisma.Decimal) {
  if (!value.isFinite() || value.isNegative() || value.greaterThan(maximumInventoryAmount))
    throw new AppError(
      422,
      'INVENTORY_AMOUNT_TOO_LARGE',
      'Inventory amount or stock exceeds the supported limit',
    );
  return value;
}

export class InventoryStockService {
  constructor(private readonly repository: InventoryRepository) {}

  // ==================== RECEIPTS (NHẬP KHO) ====================
  async createReceipt(scope: InventoryScope, input: CreateReceiptInput) {
    return this.repository.withHotelLock(scope.hotelId, async (repo) => {
      if (input.supplierId) {
        const supplier = await repo.findSupplierById(scope.hotelId, BigInt(input.supplierId));
        if (!supplier) {
          throw new AppError(404, 'SUPPLIER_NOT_FOUND', 'Supplier not found');
        }
        if (!supplier.isActive) {
          throw new AppError(409, 'SUPPLIER_INACTIVE', 'Supplier is inactive');
        }
      }

      const receiptNumber =
        input.receiptNumber?.trim() ||
        `REC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

      const existingReceipt = await repo.findReceiptByNumber(scope.hotelId, receiptNumber);
      if (existingReceipt) {
        throw new AppError(
          409,
          'RECEIPT_NUMBER_EXISTS',
          `Receipt number ${receiptNumber} already exists in this hotel`,
        );
      }

      const itemIds = Array.from(new Set(input.items.map((i) => BigInt(i.itemId))));
      const lockedItems = await repo.lockItemsForUpdate(scope.hotelId, itemIds);
      const itemMap = new Map(lockedItems.map((item) => [item.id, item]));

      for (const line of input.items) {
        const item = itemMap.get(BigInt(line.itemId));
        if (!item) {
          throw new AppError(404, 'ITEM_NOT_FOUND', `Item with ID ${line.itemId} not found`);
        }
        if (!item.isActive) {
          throw new AppError(
            409,
            'ITEM_INACTIVE',
            `Item ${item.name} (${item.code}) is inactive and cannot receive stock`,
          );
        }
      }

      let receiptTotalAmount = new Prisma.Decimal('0.00');
      const preparedLines = input.items.map((line) => {
        const qty = new Prisma.Decimal(line.quantity);
        const price = new Prisma.Decimal(line.unitPrice ?? '0.00');
        const lineTotal = requireInventoryRange(
          qty.mul(price).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
        );
        receiptTotalAmount = receiptTotalAmount.add(lineTotal);
        return {
          itemId: BigInt(line.itemId),
          quantity: qty,
          unitPrice: price,
          lineTotal,
          notes: line.notes ?? null,
        };
      });

      requireInventoryRange(receiptTotalAmount);

      const receiptDate = await stockDocumentDate(repo, scope.hotelId, input.receiptDate);
      const receipt = await repo.createReceipt(
        {
          hotelId: scope.hotelId,
          supplierId: input.supplierId ? BigInt(input.supplierId) : null,
          receiptNumber,
          receiptDate,
          totalAmount: receiptTotalAmount,
          paymentTracking: 'TRACKED',
          notes: input.notes ?? null,
          createdBy: scope.actorId,
        },
        preparedLines,
      );

      const mergedByItem = new Map<
        bigint,
        { totalQty: Prisma.Decimal; firstNotes: string | null }
      >();
      for (const line of preparedLines) {
        const existing = mergedByItem.get(line.itemId);
        if (existing) {
          existing.totalQty = existing.totalQty.add(line.quantity);
        } else {
          mergedByItem.set(line.itemId, { totalQty: line.quantity, firstNotes: line.notes });
        }
      }

      // Update each item's stock and batch movement records into one createMany call.
      const movements: Prisma.InventoryMovementCreateManyInput[] = [];
      for (const [itemId, merged] of mergedByItem) {
        const item = itemMap.get(itemId)!;
        const prevStock = item.currentStock;
        const newStock = requireInventoryRange(prevStock.add(merged.totalQty));

        await repo.updateItem(scope.hotelId, itemId, {
          currentStock: newStock,
        });

        movements.push({
          hotelId: scope.hotelId,
          itemId,
          type: 'RECEIPT',
          quantity: merged.totalQty,
          previousStock: prevStock,
          currentStock: newStock,
          referenceType: 'STOCK_RECEIPT',
          referenceId: receipt.id,
          referenceNumber: receipt.receiptNumber,
          notes: merged.firstNotes || `Stock Receipt ${receipt.receiptNumber}`,
          createdBy: scope.actorId,
        });
      }
      await repo.createMovements(movements);

      if (input.initialPayment) {
        if (!repo.workflow)
          throw new AppError(503, 'SUPPLIER_PAYMENTS_UNAVAILABLE', 'Supplier payments unavailable');
        await repo.workflow.pay(scope, receipt.id, input.initialPayment);
      }
      return receiptView(receipt);
    });
  }

  async getReceipts(scope: InventoryScope, query: ReceiptQuery) {
    const { items, total } = await this.repository.listReceipts(scope.hotelId, query);
    return pageResult(items.map(receiptView), total, query);
  }

  async getReceiptById(scope: InventoryScope, id: bigint) {
    const receipt = await this.repository.findReceiptById(scope.hotelId, id);
    if (!receipt) {
      throw new AppError(404, 'RECEIPT_NOT_FOUND', 'Stock receipt not found');
    }
    return receiptView(receipt);
  }

  // ==================== ISSUES (XUẤT KHO) ====================
  async createIssue(scope: InventoryScope, input: CreateIssueInput, key?: string) {
    return this.repository.withHotelLock(scope.hotelId, async (repo) => {
      if (!key) return postStockIssue(repo, scope, input);

      const requestKeyHash = createHash('sha256').update(key).digest('hex');
      const requestHash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
      const previous = await repo.findIssueByRequest(scope.hotelId, scope.actorId, requestKeyHash);
      if (previous) {
        if (previous.requestHash !== requestHash)
          throw new AppError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'This request key was used for a different stock issue',
          );
        return issueView(previous);
      }
      return postStockIssue(repo, scope, input, undefined, { requestKeyHash, requestHash });
    });
  }

  async getIssues(scope: InventoryScope, query: IssueQuery) {
    const { items, total } = await this.repository.listIssues(scope.hotelId, query);
    return pageResult(items.map(issueView), total, query);
  }

  async getIssueById(scope: InventoryScope, id: bigint) {
    const issue = await this.repository.findIssueById(scope.hotelId, id);
    if (!issue) {
      throw new AppError(404, 'ISSUE_NOT_FOUND', 'Stock issue not found');
    }
    return issueView(issue);
  }

  // ==================== ADJUSTMENTS (KIỂM KÊ / ĐIỀU CHỈNH) ====================
  async createAdjustment(scope: InventoryScope, input: CreateAdjustmentInput) {
    return this.repository.withHotelLock(scope.hotelId, async (repo) => {
      const adjustmentNumber =
        input.adjustmentNumber?.trim() ||
        `ADJ-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

      const existing = await repo.findAdjustmentByNumber(scope.hotelId, adjustmentNumber);
      if (existing) {
        throw new AppError(
          409,
          'ADJUSTMENT_NUMBER_EXISTS',
          `Adjustment number ${adjustmentNumber} already exists in this hotel`,
        );
      }

      const itemId = BigInt(input.itemId);
      const lockedItems = await repo.lockItemsForUpdate(scope.hotelId, [itemId]);
      const item = lockedItems[0];
      if (!item) {
        throw new AppError(404, 'ITEM_NOT_FOUND', `Item with ID ${input.itemId} not found`);
      }
      if (!item.isActive) {
        throw new AppError(
          409,
          'ITEM_INACTIVE',
          `Item ${item.name} (${item.code}) is inactive and cannot be adjusted`,
        );
      }

      const systemQuantity = item.currentStock;
      const actualQuantity = new Prisma.Decimal(input.actualQuantity);
      const difference = actualQuantity.sub(systemQuantity);

      const adjustment = await repo.createAdjustment({
        hotelId: scope.hotelId,
        adjustmentNumber,
        itemId,
        systemQuantity,
        actualQuantity,
        difference,
        reason: input.reason,
        createdBy: scope.actorId,
      });

      await repo.updateItem(scope.hotelId, itemId, {
        currentStock: actualQuantity,
      });

      await repo.createMovement({
        hotelId: scope.hotelId,
        itemId,
        type: 'ADJUSTMENT',
        quantity: difference,
        previousStock: systemQuantity,
        currentStock: actualQuantity,
        referenceType: 'STOCK_ADJUSTMENT',
        referenceId: adjustment.id,
        referenceNumber: adjustment.adjustmentNumber,
        notes: `Adjustment: ${input.reason}`,
        createdBy: scope.actorId,
      });

      return adjustmentView(adjustment);
    });
  }

  // ==================== MOVEMENTS & SUMMARY ====================
  async getMovements(scope: InventoryScope, query: MovementQuery) {
    const { items, total } = await this.repository.listMovements(scope.hotelId, query);
    return pageResult(items.map(movementView), total, query);
  }

  async getSummary(scope: InventoryScope) {
    return this.repository.getInventorySummary(scope.hotelId);
  }

  async getLowStock(scope: InventoryScope, query: LowStockQuery) {
    const { items, total } = await this.repository.listLowStockItems(scope.hotelId, query);
    return pageResult(items.map(itemView), total, query);
  }
}
