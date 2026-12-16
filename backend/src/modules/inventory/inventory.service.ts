import { InventoryCatalogService } from './inventory-catalog.service.js';
import { InventoryStockService } from './inventory-stock.service.js';
import type {
  CategoryQuery,
  CreateAdjustmentInput,
  CreateCategoryInput,
  CreateIssueInput,
  CreateItemInput,
  CreateReceiptInput,
  CreateSupplierInput,
  InventoryRepository,
  InventoryScope,
  IssueQuery,
  ItemQuery,
  LowStockQuery,
  MovementQuery,
  ReceiptQuery,
  SupplierQuery,
  UpdateCategoryInput,
  UpdateItemInput,
  UpdateSupplierInput,
} from './inventory.types.js';

export class InventoryService {
  private readonly catalog: InventoryCatalogService;
  private readonly stock: InventoryStockService;

  constructor(repository: InventoryRepository) {
    this.catalog = new InventoryCatalogService(repository);
    this.stock = new InventoryStockService(repository);
  }

  // ==================== CATEGORIES ====================
  createCategory(scope: InventoryScope, input: CreateCategoryInput) {
    return this.catalog.createCategory(scope, input);
  }

  getCategories(scope: InventoryScope, query: CategoryQuery) {
    return this.catalog.getCategories(scope, query);
  }

  getCategoryById(scope: InventoryScope, id: bigint) {
    return this.catalog.getCategoryById(scope, id);
  }

  updateCategory(scope: InventoryScope, id: bigint, input: UpdateCategoryInput) {
    return this.catalog.updateCategory(scope, id, input);
  }

  deactivateCategory(scope: InventoryScope, id: bigint) {
    return this.catalog.deactivateCategory(scope, id);
  }

  // ==================== SUPPLIERS ====================
  createSupplier(scope: InventoryScope, input: CreateSupplierInput) {
    return this.catalog.createSupplier(scope, input);
  }

  getSuppliers(scope: InventoryScope, query: SupplierQuery) {
    return this.catalog.getSuppliers(scope, query);
  }

  getSupplierById(scope: InventoryScope, id: bigint) {
    return this.catalog.getSupplierById(scope, id);
  }

  updateSupplier(scope: InventoryScope, id: bigint, input: UpdateSupplierInput) {
    return this.catalog.updateSupplier(scope, id, input);
  }

  deactivateSupplier(scope: InventoryScope, id: bigint) {
    return this.catalog.deactivateSupplier(scope, id);
  }

  // ==================== ITEMS ====================
  createItem(scope: InventoryScope, input: CreateItemInput) {
    return this.catalog.createItem(scope, input);
  }

  getItems(scope: InventoryScope, query: ItemQuery) {
    return this.catalog.getItems(scope, query);
  }

  getItemById(scope: InventoryScope, id: bigint) {
    return this.catalog.getItemById(scope, id);
  }

  updateItem(scope: InventoryScope, id: bigint, input: UpdateItemInput) {
    return this.catalog.updateItem(scope, id, input);
  }

  deactivateItem(scope: InventoryScope, id: bigint) {
    return this.catalog.deactivateItem(scope, id);
  }

  // ==================== RECEIPTS ====================
  createReceipt(scope: InventoryScope, input: CreateReceiptInput) {
    return this.stock.createReceipt(scope, input);
  }

  getReceipts(scope: InventoryScope, query: ReceiptQuery) {
    return this.stock.getReceipts(scope, query);
  }

  getReceiptById(scope: InventoryScope, id: bigint) {
    return this.stock.getReceiptById(scope, id);
  }

  // ==================== ISSUES ====================
  createIssue(scope: InventoryScope, input: CreateIssueInput, key?: string) {
    return this.stock.createIssue(scope, input, key);
  }

  getIssues(scope: InventoryScope, query: IssueQuery) {
    return this.stock.getIssues(scope, query);
  }

  getIssueById(scope: InventoryScope, id: bigint) {
    return this.stock.getIssueById(scope, id);
  }

  // ==================== ADJUSTMENTS ====================
  createAdjustment(scope: InventoryScope, input: CreateAdjustmentInput) {
    return this.stock.createAdjustment(scope, input);
  }

  // ==================== MOVEMENTS & SUMMARY ====================
  getMovements(scope: InventoryScope, query: MovementQuery) {
    return this.stock.getMovements(scope, query);
  }

  getSummary(scope: InventoryScope) {
    return this.stock.getSummary(scope);
  }

  getLowStock(scope: InventoryScope, query: LowStockQuery) {
    return this.stock.getLowStock(scope, query);
  }
}
