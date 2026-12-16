import { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../shared/errors/app-error.js';
import { pageResult } from '../../shared/validation/room-input.js';
import {
  categoryView,
  itemView,
  supplierView,
  type CategoryQuery,
  type CreateCategoryInput,
  type CreateItemInput,
  type CreateSupplierInput,
  type InventoryRepository,
  type InventoryScope,
  type ItemQuery,
  type SupplierQuery,
  type UpdateCategoryInput,
  type UpdateItemInput,
  type UpdateSupplierInput,
} from './inventory.types.js';

export class InventoryCatalogService {
  constructor(private readonly repository: InventoryRepository) {}

  // ==================== CATEGORIES ====================
  async createCategory(scope: InventoryScope, input: CreateCategoryInput) {
    const existing = await this.repository.findCategoryByCode(scope.hotelId, input.code);
    if (existing) {
      throw new AppError(409, 'CATEGORY_CODE_EXISTS', 'Category code already exists in this hotel');
    }
    const category = await this.repository.createCategory({
      hotelId: scope.hotelId,
      code: input.code,
      name: input.name,
      description: input.description ?? null,
    });
    return categoryView(category);
  }

  async getCategories(scope: InventoryScope, query: CategoryQuery) {
    const { items, total } = await this.repository.listCategories(scope.hotelId, query);
    return pageResult(items.map(categoryView), total, query);
  }

  async getCategoryById(scope: InventoryScope, id: bigint) {
    const category = await this.repository.findCategoryById(scope.hotelId, id);
    if (!category) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }
    return categoryView(category);
  }

  async updateCategory(scope: InventoryScope, id: bigint, input: UpdateCategoryInput) {
    const existing = await this.repository.findCategoryById(scope.hotelId, id);
    if (!existing) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }
    if (input.code && input.code !== existing.code) {
      const duplicate = await this.repository.findCategoryByCode(scope.hotelId, input.code, id);
      if (duplicate) {
        throw new AppError(
          409,
          'CATEGORY_CODE_EXISTS',
          'Category code already exists in this hotel',
        );
      }
    }
    const updated = await this.repository.updateCategory(scope.hotelId, id, {
      ...(input.code ? { code: input.code } : {}),
      ...(input.name ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    });
    return categoryView(updated);
  }

  async deactivateCategory(scope: InventoryScope, id: bigint) {
    const existing = await this.repository.findCategoryById(scope.hotelId, id);
    if (!existing) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    }
    const countItems = await this.repository.countItemsUsingCategory(scope.hotelId, id);
    if (countItems > 0) {
      throw new AppError(
        409,
        'CATEGORY_IN_USE',
        'Cannot deactivate category that is still assigned to active or existing items',
      );
    }
    const updated = await this.repository.updateCategory(scope.hotelId, id, {
      isActive: false,
    });
    return categoryView(updated);
  }

  // ==================== SUPPLIERS ====================
  async createSupplier(scope: InventoryScope, input: CreateSupplierInput) {
    const existing = await this.repository.findSupplierByCode(scope.hotelId, input.code);
    if (existing) {
      throw new AppError(409, 'SUPPLIER_CODE_EXISTS', 'Supplier code already exists in this hotel');
    }
    const supplier = await this.repository.createSupplier({
      hotelId: scope.hotelId,
      code: input.code,
      name: input.name,
      contactPerson: input.contactPerson ?? null,
      phone: input.phone ?? null,
      email: input.email ?? null,
      address: input.address ?? null,
      notes: input.notes ?? null,
    });
    return supplierView(supplier);
  }

  async getSuppliers(scope: InventoryScope, query: SupplierQuery) {
    const { items, total } = await this.repository.listSuppliers(scope.hotelId, query);
    return pageResult(items.map(supplierView), total, query);
  }

  async getSupplierById(scope: InventoryScope, id: bigint) {
    const supplier = await this.repository.findSupplierById(scope.hotelId, id);
    if (!supplier) {
      throw new AppError(404, 'SUPPLIER_NOT_FOUND', 'Supplier not found');
    }
    return supplierView(supplier);
  }

  async updateSupplier(scope: InventoryScope, id: bigint, input: UpdateSupplierInput) {
    const existing = await this.repository.findSupplierById(scope.hotelId, id);
    if (!existing) {
      throw new AppError(404, 'SUPPLIER_NOT_FOUND', 'Supplier not found');
    }
    if (input.code && input.code !== existing.code) {
      const duplicate = await this.repository.findSupplierByCode(scope.hotelId, input.code, id);
      if (duplicate) {
        throw new AppError(
          409,
          'SUPPLIER_CODE_EXISTS',
          'Supplier code already exists in this hotel',
        );
      }
    }
    const updated = await this.repository.updateSupplier(scope.hotelId, id, {
      ...(input.code ? { code: input.code } : {}),
      ...(input.name ? { name: input.name } : {}),
      ...(input.contactPerson !== undefined ? { contactPerson: input.contactPerson } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    });
    return supplierView(updated);
  }

  async deactivateSupplier(scope: InventoryScope, id: bigint) {
    const existing = await this.repository.findSupplierById(scope.hotelId, id);
    if (!existing) {
      throw new AppError(404, 'SUPPLIER_NOT_FOUND', 'Supplier not found');
    }
    const updated = await this.repository.updateSupplier(scope.hotelId, id, {
      isActive: false,
    });
    return supplierView(updated);
  }

  // ==================== ITEMS ====================
  async createItem(scope: InventoryScope, input: CreateItemInput) {
    const category = await this.repository.findCategoryById(
      scope.hotelId,
      BigInt(input.categoryId),
    );
    if (!category || !category.isActive) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found or inactive');
    }

    const existing = await this.repository.findItemByCode(scope.hotelId, input.code);
    if (existing) {
      throw new AppError(409, 'ITEM_CODE_EXISTS', 'Item code already exists in this hotel');
    }

    const item = await this.repository.createItem({
      hotelId: scope.hotelId,
      categoryId: BigInt(input.categoryId),
      code: input.code,
      name: input.name,
      unit: input.unit,
      materialType: input.materialType ?? 'UNCLASSIFIED',
      description: input.description ?? null,
      minStockLevel: new Prisma.Decimal(input.minStockLevel ?? '0.00'),
      currentStock: new Prisma.Decimal('0.00'), // Cannot be set directly via create
      isActive: true,
    });
    return itemView(item);
  }

  async getItems(scope: InventoryScope, query: ItemQuery) {
    const { items, total } = await this.repository.listItems(scope.hotelId, query);
    return pageResult(items.map(itemView), total, query);
  }

  async getItemById(scope: InventoryScope, id: bigint) {
    const item = await this.repository.findItemById(scope.hotelId, id);
    if (!item) {
      throw new AppError(404, 'ITEM_NOT_FOUND', 'Item not found');
    }
    return itemView(item);
  }

  async updateItem(scope: InventoryScope, id: bigint, input: UpdateItemInput) {
    return this.repository.withHotelLock(scope.hotelId, async (repo) => {
      const existing = await repo.findItemById(scope.hotelId, id);
      if (!existing) {
        throw new AppError(404, 'ITEM_NOT_FOUND', 'Item not found');
      }

      if (input.code && input.code !== existing.code) {
        const duplicate = await repo.findItemByCode(scope.hotelId, input.code, id);
        if (duplicate) {
          throw new AppError(409, 'ITEM_CODE_EXISTS', 'Item code already exists in this hotel');
        }
      }

      if (input.categoryId && BigInt(input.categoryId) !== existing.categoryId) {
        const category = await repo.findCategoryById(scope.hotelId, BigInt(input.categoryId));
        if (!category || !category.isActive) {
          throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found or inactive');
        }
      }

      if (
        input.unit &&
        input.unit !== existing.unit &&
        (await repo.countMovementsUsingItem(scope.hotelId, id))
      )
        throw new AppError(
          409,
          'ITEM_UNIT_IN_USE',
          'Cannot change units after stock movements; create a separate material SKU',
        );

      // Direct update of currentStock is forbidden! We deliberately exclude currentStock.
      const updated = await repo.updateItem(scope.hotelId, id, {
        ...(input.code ? { code: input.code } : {}),
        ...(input.name ? { name: input.name } : {}),
        ...(input.categoryId ? { categoryId: BigInt(input.categoryId) } : {}),
        ...(input.unit ? { unit: input.unit } : {}),
        ...(input.materialType ? { materialType: input.materialType } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.minStockLevel !== undefined
          ? { minStockLevel: new Prisma.Decimal(input.minStockLevel) }
          : {}),
      });
      return itemView(updated);
    });
  }

  async deactivateItem(scope: InventoryScope, id: bigint) {
    const existing = await this.repository.findItemById(scope.hotelId, id);
    if (!existing) {
      throw new AppError(404, 'ITEM_NOT_FOUND', 'Item not found');
    }
    const updated = await this.repository.updateItem(scope.hotelId, id, {
      isActive: false,
    });
    return itemView(updated);
  }
}
