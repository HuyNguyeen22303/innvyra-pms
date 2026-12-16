import { inventoryPermissions } from '../modules/inventory/inventory.types.js';
import {
  bearerSecurity as security,
  csrfHeaderWithDescription,
  envelope,
  error,
  idPathParam,
  idSchema,
  json,
  jsonBody,
  limitParam,
  pageEnvelope,
  pageParam,
  queryParam,
  ref,
  timestamp,
} from './openapi-helpers.js';

const id = idSchema({ description: 'Unsigned BIGINT decimal string', example: '1' });
const inventoryDecimal = {
  oneOf: [
    { type: 'string', pattern: '^(0|[1-9][0-9]{0,11})(\\.[0-9]{1,2})?$' },
    { type: 'number', minimum: 0, maximum: 999999999999.99, multipleOf: 0.01 },
  ],
  description:
    'Non-negative DECIMAL(14,2): at most 12 integer and 2 fractional digits. Receipt line totals round half up to 2 digits; the header sums rounded lines. Out-of-range amounts/stock return 422 atomically.',
};

const csrf = csrfHeaderWithDescription(
  'Required custom header for CSRF protection on mutating requests.',
);
const idParam = idPathParam(id);

export const inventorySchemas = {
  InventoryCategory: {
    type: 'object',
    required: ['id', 'hotelId', 'code', 'name', 'isActive', 'createdAt', 'updatedAt'],
    properties: {
      id,
      hotelId: id,
      code: { type: 'string', example: 'HOUSEKEEPING' },
      name: { type: 'string', example: 'Housekeeping Supplies' },
      description: { type: 'string', nullable: true, example: 'Cleaning supplies and amenities' },
      isActive: { type: 'boolean', example: true },
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  },
  CreateInventoryCategory: {
    type: 'object',
    required: ['code', 'name'],
    properties: {
      code: { type: 'string', minLength: 1, maxLength: 50, example: 'HOUSEKEEPING' },
      name: { type: 'string', minLength: 1, maxLength: 150, example: 'Housekeeping Supplies' },
      description: { type: 'string', nullable: true, maxLength: 5000 },
    },
  },
  UpdateInventoryCategory: {
    type: 'object',
    properties: {
      code: { type: 'string', minLength: 1, maxLength: 50 },
      name: { type: 'string', minLength: 1, maxLength: 150 },
      description: { type: 'string', nullable: true, maxLength: 5000 },
      isActive: { type: 'boolean' },
    },
  },
  Supplier: {
    type: 'object',
    required: ['id', 'hotelId', 'code', 'name', 'isActive', 'createdAt', 'updatedAt'],
    properties: {
      id,
      hotelId: id,
      code: { type: 'string', example: 'SUP-001' },
      name: { type: 'string', example: 'Vinamilk Supply Corp' },
      contactPerson: { type: 'string', nullable: true, example: 'Nguyễn Văn Nam' },
      phone: { type: 'string', nullable: true, example: '0901234567' },
      email: { type: 'string', format: 'email', nullable: true, example: 'contact@vinamilk.test' },
      address: { type: 'string', nullable: true, example: '10 Tân Trào, Quận 7, TP. HCM' },
      notes: { type: 'string', nullable: true },
      isActive: { type: 'boolean', example: true },
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  },
  CreateSupplier: {
    type: 'object',
    required: ['code', 'name'],
    properties: {
      code: { type: 'string', minLength: 1, maxLength: 50, example: 'SUP-001' },
      name: { type: 'string', minLength: 1, maxLength: 191, example: 'Vinamilk Supply Corp' },
      contactPerson: { type: 'string', nullable: true, maxLength: 150 },
      phone: { type: 'string', nullable: true, maxLength: 50 },
      email: { type: 'string', format: 'email', nullable: true, maxLength: 191 },
      address: { type: 'string', nullable: true, maxLength: 255 },
      notes: { type: 'string', nullable: true, maxLength: 5000 },
    },
  },
  UpdateSupplier: {
    type: 'object',
    properties: {
      code: { type: 'string', minLength: 1, maxLength: 50 },
      name: { type: 'string', minLength: 1, maxLength: 191 },
      contactPerson: { type: 'string', nullable: true, maxLength: 150 },
      phone: { type: 'string', nullable: true, maxLength: 50 },
      email: { type: 'string', format: 'email', nullable: true, maxLength: 191 },
      address: { type: 'string', nullable: true, maxLength: 255 },
      notes: { type: 'string', nullable: true, maxLength: 5000 },
      isActive: { type: 'boolean' },
    },
  },
  InventoryItem: {
    type: 'object',
    required: [
      'id',
      'hotelId',
      'categoryId',
      'category',
      'code',
      'name',
      'unit',
      'currentStock',
      'minStockLevel',
      'isLowStock',
      'isOutOfStock',
      'isActive',
      'createdAt',
      'updatedAt',
    ],
    properties: {
      id,
      hotelId: id,
      categoryId: id,
      category: {
        type: 'object',
        properties: {
          id,
          code: { type: 'string' },
          name: { type: 'string' },
          isActive: { type: 'boolean' },
        },
      },
      code: { type: 'string', example: 'ITEM-SHAMPOO' },
      name: { type: 'string', example: 'Dầu gội mini 30ml' },
      unit: { type: 'string', example: 'bottle' },
      description: { type: 'string', nullable: true },
      currentStock: { type: 'string', example: '150.00' },
      minStockLevel: { type: 'string', example: '50.00' },
      isLowStock: { type: 'boolean', example: false },
      isOutOfStock: { type: 'boolean', example: false },
      isActive: { type: 'boolean', example: true },
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  },
  CreateInventoryItem: {
    type: 'object',
    required: ['code', 'name', 'categoryId', 'unit'],
    properties: {
      code: { type: 'string', minLength: 1, maxLength: 50, example: 'ITEM-SHAMPOO' },
      name: { type: 'string', minLength: 1, maxLength: 191, example: 'Dầu gội mini 30ml' },
      categoryId: { type: 'string', example: '1' },
      unit: { type: 'string', minLength: 1, maxLength: 30, example: 'bottle' },
      description: { type: 'string', nullable: true, maxLength: 5000 },
      minStockLevel: { ...inventoryDecimal, example: '50.00', default: '0.00' },
    },
    description:
      'Creates a new inventory item. Initial current stock is always 0.00 and cannot be set directly.',
  },
  UpdateInventoryItem: {
    type: 'object',
    properties: {
      code: { type: 'string', minLength: 1, maxLength: 50 },
      name: { type: 'string', minLength: 1, maxLength: 191 },
      categoryId: { type: 'string' },
      unit: { type: 'string', minLength: 1, maxLength: 30 },
      description: { type: 'string', nullable: true, maxLength: 5000 },
      minStockLevel: { ...inventoryDecimal },
    },
    description:
      'Current stock cannot be updated directly through this endpoint. Stock changes only through receipts, issues, or adjustments.',
  },
  StockReceiptItem: {
    type: 'object',
    required: ['id', 'itemId', 'item', 'quantity', 'unitPrice', 'lineTotal', 'createdAt'],
    properties: {
      id,
      itemId: id,
      item: {
        type: 'object',
        properties: {
          id,
          code: { type: 'string' },
          name: { type: 'string' },
          unit: { type: 'string' },
        },
      },
      quantity: { type: 'string', example: '100.00' },
      unitPrice: { type: 'string', example: '15000.00' },
      lineTotal: { type: 'string', example: '1500000.00' },
      notes: { type: 'string', nullable: true },
      createdAt: timestamp,
    },
  },
  StockReceipt: {
    type: 'object',
    required: [
      'id',
      'hotelId',
      'receiptNumber',
      'receiptDate',
      'totalAmount',
      'createdBy',
      'items',
      'createdAt',
    ],
    properties: {
      id,
      hotelId: id,
      receiptNumber: { type: 'string', example: 'REC-20261018-001' },
      receiptDate: timestamp,
      supplierId: { type: 'string', nullable: true },
      supplier: {
        type: 'object',
        nullable: true,
        properties: { id, code: { type: 'string' }, name: { type: 'string' } },
      },
      totalAmount: { type: 'string', example: '1500000.00' },
      notes: { type: 'string', nullable: true },
      createdBy: id,
      creator: {
        type: 'object',
        properties: { id, fullName: { type: 'string' }, username: { type: 'string' } },
      },
      createdAt: timestamp,
      updatedAt: timestamp,
      items: { type: 'array', items: ref('StockReceiptItem') },
    },
  },
  CreateStockReceipt: {
    type: 'object',
    required: ['items'],
    properties: {
      receiptNumber: { type: 'string', maxLength: 50, example: 'REC-20261018-001' },
      supplierId: { type: 'string', nullable: true, example: '1' },
      receiptDate: { type: 'string', format: 'date-time' },
      notes: { type: 'string', nullable: true, maxLength: 5000 },
      items: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['itemId', 'quantity'],
          properties: {
            itemId: { type: 'string', example: '1' },
            quantity: {
              ...inventoryDecimal,
              not: { enum: ['0', '0.0', '0.00', 0] },
              example: '100.00',
            },
            unitPrice: { ...inventoryDecimal, example: '15000.00', default: '0.00' },
            notes: { type: 'string', nullable: true, maxLength: 500 },
          },
        },
      },
    },
  },
  StockIssueItem: {
    type: 'object',
    required: ['id', 'itemId', 'item', 'quantity', 'createdAt'],
    properties: {
      id,
      itemId: id,
      item: {
        type: 'object',
        properties: {
          id,
          code: { type: 'string' },
          name: { type: 'string' },
          unit: { type: 'string' },
        },
      },
      quantity: { type: 'string', example: '20.00' },
      notes: { type: 'string', nullable: true },
      createdAt: timestamp,
    },
  },
  StockIssue: {
    type: 'object',
    required: [
      'id',
      'hotelId',
      'issueNumber',
      'issueDate',
      'department',
      'createdBy',
      'items',
      'createdAt',
    ],
    properties: {
      id,
      hotelId: id,
      issueNumber: { type: 'string', example: 'ISS-20261018-001' },
      issueDate: timestamp,
      department: { type: 'string', example: 'HOUSEKEEPING' },
      purpose: { type: 'string', nullable: true, example: 'Turnover cleaning floor 3' },
      notes: { type: 'string', nullable: true },
      createdBy: id,
      creator: {
        type: 'object',
        properties: { id, fullName: { type: 'string' }, username: { type: 'string' } },
      },
      createdAt: timestamp,
      updatedAt: timestamp,
      items: { type: 'array', items: ref('StockIssueItem') },
    },
  },
  CreateStockIssue: {
    type: 'object',
    required: ['department', 'items'],
    properties: {
      issueNumber: { type: 'string', maxLength: 50, example: 'ISS-20261018-001' },
      issueDate: { type: 'string', format: 'date-time' },
      department: { type: 'string', minLength: 1, maxLength: 100, example: 'HOUSEKEEPING' },
      purpose: {
        type: 'string',
        nullable: true,
        maxLength: 500,
        example: 'Daily turnover replenishment',
      },
      notes: { type: 'string', nullable: true, maxLength: 5000 },
      items: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['itemId', 'quantity'],
          properties: {
            itemId: { type: 'string', example: '1' },
            quantity: {
              ...inventoryDecimal,
              not: { enum: ['0', '0.0', '0.00', 0] },
              example: '20.00',
            },
            notes: { type: 'string', nullable: true, maxLength: 500 },
          },
        },
      },
    },
  },
  StockAdjustment: {
    type: 'object',
    required: [
      'id',
      'hotelId',
      'adjustmentNumber',
      'itemId',
      'item',
      'systemQuantity',
      'actualQuantity',
      'difference',
      'reason',
      'createdBy',
      'createdAt',
    ],
    properties: {
      id,
      hotelId: id,
      adjustmentNumber: { type: 'string', example: 'ADJ-20261018-001' },
      itemId: id,
      item: {
        type: 'object',
        properties: {
          id,
          code: { type: 'string' },
          name: { type: 'string' },
          unit: { type: 'string' },
        },
      },
      systemQuantity: { type: 'string', example: '100.00' },
      actualQuantity: { type: 'string', example: '95.00' },
      difference: { type: 'string', example: '-5.00' },
      reason: { type: 'string', example: 'Damaged bottles during transport' },
      createdBy: id,
      creator: {
        type: 'object',
        properties: { id, fullName: { type: 'string' }, username: { type: 'string' } },
      },
      createdAt: timestamp,
    },
  },
  CreateStockAdjustment: {
    type: 'object',
    required: ['itemId', 'actualQuantity', 'reason'],
    properties: {
      adjustmentNumber: { type: 'string', maxLength: 50, example: 'ADJ-20261018-001' },
      itemId: { type: 'string', example: '1' },
      actualQuantity: { ...inventoryDecimal, example: '95.00' },
      reason: {
        type: 'string',
        minLength: 1,
        maxLength: 500,
        example: 'Stock discrepancy found during monthly count',
      },
    },
  },
  InventoryMovement: {
    type: 'object',
    required: [
      'id',
      'hotelId',
      'itemId',
      'item',
      'type',
      'quantity',
      'previousStock',
      'currentStock',
      'referenceType',
      'createdBy',
      'createdAt',
    ],
    properties: {
      id,
      hotelId: id,
      itemId: id,
      item: {
        type: 'object',
        properties: {
          id,
          code: { type: 'string' },
          name: { type: 'string' },
          unit: { type: 'string' },
        },
      },
      type: { type: 'string', enum: ['RECEIPT', 'ISSUE', 'ADJUSTMENT'] },
      quantity: { type: 'string', example: '+50.00' },
      previousStock: { type: 'string', example: '100.00' },
      currentStock: { type: 'string', example: '150.00' },
      referenceType: { type: 'string', example: 'STOCK_RECEIPT' },
      referenceId: { type: 'string', nullable: true },
      referenceNumber: { type: 'string', nullable: true },
      notes: { type: 'string', nullable: true },
      createdBy: id,
      creator: {
        type: 'object',
        properties: { id, fullName: { type: 'string' }, username: { type: 'string' } },
      },
      createdAt: timestamp,
    },
  },
  InventorySummary: {
    type: 'object',
    required: [
      'totalActiveItems',
      'lowStockItemsCount',
      'outOfStockItemsCount',
      'totalCategories',
      'categories',
      'totalInventoryEstimatedValue',
    ],
    properties: {
      totalActiveItems: { type: 'integer', example: 42 },
      lowStockItemsCount: { type: 'integer', example: 3 },
      outOfStockItemsCount: { type: 'integer', example: 1 },
      totalCategories: { type: 'integer', example: 6 },
      categories: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id,
            code: { type: 'string', example: 'HOUSEKEEPING' },
            name: { type: 'string', example: 'Housekeeping Supplies' },
            totalItems: { type: 'integer', example: 15 },
            lowStockItems: { type: 'integer', example: 2 },
          },
        },
      },
      totalInventoryEstimatedValue: { type: 'string', example: '18500000.00' },
    },
  },
};

const readErrors = {
  401: error('Unauthorized'),
  403: error('Forbidden'),
  500: error('Internal server error'),
};
const writeErrors = {
  400: error('Malformed request'),
  401: error('Unauthorized'),
  403: error('Forbidden / CSRF rejected'),
  422: error('Validation failed'),
  500: error('Internal server error'),
};
const deactivateErrors = {
  401: error('Unauthorized'),
  403: error('Forbidden / CSRF rejected'),
  500: error('Internal server error'),
};
const searchParam = queryParam('search', { type: 'string' });
const isActiveParam = queryParam('isActive', { type: 'boolean' });
const dateRangeParams = [
  queryParam('startDate', { type: 'string', format: 'date' }),
  queryParam('endDate', { type: 'string', format: 'date' }),
];

const readOp = (
  summary: string,
  responseDesc: string,
  schema: string,
  options: {
    description?: string;
    parameters?: object[];
    paged?: boolean;
    notFound?: string;
  } = {},
) => ({
  tags: ['Inventory'],
  summary,
  ...(options.description !== undefined ? { description: options.description } : {}),
  security,
  ...(options.parameters ? { parameters: options.parameters } : {}),
  responses: {
    200: {
      description: responseDesc,
      content: json(options.paged ? pageEnvelope(ref(schema)) : envelope(ref(schema))),
    },
    ...readErrors,
    ...(options.notFound ? { 404: error(options.notFound) } : {}),
  },
});

const writeOp = (
  summary: string,
  bodySchema: string,
  responseDesc: string,
  responseSchema: string,
  options: {
    description?: string;
    created?: boolean;
    withId?: boolean;
    extraParams?: object[];
    notFound?: string;
    conflict?: string;
  } = {},
) => ({
  tags: ['Inventory'],
  summary,
  ...(options.description !== undefined ? { description: options.description } : {}),
  security,
  parameters: [
    ...(options.withId ? [idParam] : []),
    csrf,
    ...(options.extraParams ?? []),
  ],
  requestBody: jsonBody(ref(bodySchema)),
  responses: {
    [options.created ? 201 : 200]: {
      description: responseDesc,
      content: json(envelope(ref(responseSchema))),
    },
    ...writeErrors,
    ...(options.notFound ? { 404: error(options.notFound) } : {}),
    ...(options.conflict ? { 409: error(options.conflict) } : {}),
  },
});

const deactivateOp = (
  summary: string,
  responseDesc: string,
  responseSchema: string,
  options: { description?: string; notFound: string; conflict?: string },
) => ({
  tags: ['Inventory'],
  summary,
  ...(options.description !== undefined ? { description: options.description } : {}),
  security,
  parameters: [idParam, csrf],
  responses: {
    200: { description: responseDesc, content: json(envelope(ref(responseSchema))) },
    ...deactivateErrors,
    404: error(options.notFound),
    ...(options.conflict ? { 409: error(options.conflict) } : {}),
  },
});

export const inventoryPaths = {
  '/inventory/summary': {
    get: readOp(
      'Get inventory summary dashboard',
      'Inventory summary overview',
      'InventorySummary',
      {
        description: `Roles: ${inventoryPermissions.summaryRead.join(', ')}. Scoped to authenticated user\\'s hotel.`,
      },
    ),
  },
  '/inventory/low-stock': {
    get: readOp('Get low stock items list', 'Low stock items', 'InventoryItem', {
      description: `Roles: ${inventoryPermissions.lowStockRead.join(', ')}. Lists active items whose current stock is at or below their configured minStockLevel.`,
      parameters: [pageParam, limitParam, queryParam('categoryId', id)],
      paged: true,
    }),
  },
  '/inventory/categories': {
    post: writeOp(
      'Create inventory category',
      'CreateInventoryCategory',
      'Category created',
      'InventoryCategory',
      {
        description: `Roles: ${inventoryPermissions.categoryWrite.join(', ')}. Requires X-CSRF-Protection: 1.`,
        created: true,
        conflict: 'Category code already exists in this hotel',
      },
    ),
    get: readOp('List inventory categories', 'Categories list', 'InventoryCategory', {
      description: `Roles: ${inventoryPermissions.categoryRead.join(', ')}.`,
      parameters: [pageParam, limitParam, searchParam, isActiveParam],
      paged: true,
    }),
  },
  '/inventory/categories/{id}': {
    get: readOp('Get inventory category details', 'Category details', 'InventoryCategory', {
      parameters: [idParam],
      notFound: 'Category not found',
    }),
    patch: writeOp(
      'Update inventory category',
      'UpdateInventoryCategory',
      'Category updated',
      'InventoryCategory',
      {
        withId: true,
        notFound: 'Category not found',
        conflict: 'Category code already exists',
      },
    ),
  },
  '/inventory/categories/{id}/deactivate': {
    patch: deactivateOp(
      'Deactivate inventory category',
      'Category deactivated',
      'InventoryCategory',
      {
        description: 'Deactivates category if no items are currently assigned to it.',
        notFound: 'Category not found',
        conflict: 'Cannot deactivate category still in use by items',
      },
    ),
  },
  '/inventory/suppliers': {
    post: writeOp('Create supplier', 'CreateSupplier', 'Supplier created', 'Supplier', {
      description: `Roles: ${inventoryPermissions.supplierWrite.join(', ')}. Requires X-CSRF-Protection: 1.`,
      created: true,
      conflict: 'Supplier code already exists',
    }),
    get: readOp('List suppliers', 'Suppliers list', 'Supplier', {
      description: `Roles: ${inventoryPermissions.supplierRead.join(', ')}.`,
      parameters: [pageParam, limitParam, searchParam, isActiveParam],
      paged: true,
    }),
  },
  '/inventory/suppliers/{id}': {
    get: readOp('Get supplier details', 'Supplier details', 'Supplier', {
      parameters: [idParam],
      notFound: 'Supplier not found',
    }),
    patch: writeOp('Update supplier', 'UpdateSupplier', 'Supplier updated', 'Supplier', {
      withId: true,
      notFound: 'Supplier not found',
      conflict: 'Supplier code already exists',
    }),
  },
  '/inventory/suppliers/{id}/deactivate': {
    patch: deactivateOp('Deactivate supplier', 'Supplier deactivated', 'Supplier', {
      notFound: 'Supplier not found',
    }),
  },
  '/inventory/items': {
    post: writeOp(
      'Create inventory item',
      'CreateInventoryItem',
      'Item created',
      'InventoryItem',
      {
        description: `Roles: ${inventoryPermissions.itemWrite.join(', ')}. Requires X-CSRF-Protection: 1. Current stock starts at 0.00 and cannot be set directly.`,
        created: true,
        notFound: 'Category not found or inactive',
        conflict: 'Item code already exists',
      },
    ),
    get: readOp('List inventory items', 'Inventory items list', 'InventoryItem', {
      description: `Roles: ${inventoryPermissions.itemRead.join(', ')}. Supports search, category filter, stock status filter, and pagination.`,
      parameters: [
        pageParam,
        limitParam,
        searchParam,
        queryParam('categoryId', id),
        isActiveParam,
        queryParam('stockStatus', {
          type: 'string',
          enum: ['ALL', 'IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK'],
          default: 'ALL',
        }),
      ],
      paged: true,
    }),
  },
  '/inventory/items/{id}': {
    get: readOp('Get inventory item details', 'Item details', 'InventoryItem', {
      parameters: [idParam],
      notFound: 'Item not found',
    }),
    patch: writeOp(
      'Update inventory item',
      'UpdateInventoryItem',
      'Item updated',
      'InventoryItem',
      {
        description: 'Updates item details. Current stock cannot be altered here.',
        withId: true,
        notFound: 'Item or category not found',
        conflict: 'Item code already exists',
      },
    ),
  },
  '/inventory/items/{id}/deactivate': {
    patch: deactivateOp('Deactivate inventory item', 'Item deactivated', 'InventoryItem', {
      description: 'Soft deactivation of inventory item. Hard delete is never allowed.',
      notFound: 'Item not found',
    }),
  },
  '/inventory/receipts': {
    post: writeOp(
      'Create stock receipt (Nhập kho)',
      'CreateStockReceipt',
      'Stock receipt created',
      'StockReceipt',
      {
        description: `Roles: ${inventoryPermissions.receiptWrite.join(', ')}. Increases item stock and logs inventory movements in an atomic database transaction.`,
        created: true,
        notFound: 'Supplier or item not found',
        conflict: 'Supplier or item inactive, or receipt number duplicate',
      },
    ),
    get: readOp('List stock receipts', 'Stock receipts list', 'StockReceipt', {
      parameters: [pageParam, limitParam, queryParam('supplierId', id), ...dateRangeParams],
      paged: true,
    }),
  },
  '/inventory/receipts/{id}': {
    get: readOp('Get stock receipt details', 'Receipt details with items', 'StockReceipt', {
      parameters: [idParam],
      notFound: 'Receipt not found',
    }),
  },
  '/inventory/issues': {
    post: writeOp(
      'Create stock issue (Xuất kho)',
      'CreateStockIssue',
      'Stock issue created',
      'StockIssue',
      {
        description: `Roles: ${inventoryPermissions.issueWrite.join(', ')}. Decreases stock and logs movements in an atomic transaction with row locking. Retry the same request with the same Idempotency-Key to retrieve the original issue without deducting stock again.`,
        created: true,
        extraParams: [
          {
            name: 'Idempotency-Key',
            in: 'header',
            required: false,
            schema: { type: 'string', minLength: 8, maxLength: 128 },
          },
        ],
        notFound: 'Item not found',
        conflict: 'Insufficient stock, item inactive or idempotency key conflict',
      },
    ),
    get: readOp('List stock issues', 'Stock issues list', 'StockIssue', {
      parameters: [
        pageParam,
        limitParam,
        queryParam('department', { type: 'string' }),
        ...dateRangeParams,
      ],
      paged: true,
    }),
  },
  '/inventory/issues/{id}': {
    get: readOp('Get stock issue details', 'Issue details with items', 'StockIssue', {
      parameters: [idParam],
      notFound: 'Issue not found',
    }),
  },
  '/inventory/adjustments': {
    post: writeOp(
      'Create stock adjustment (Kiểm kê và điều chỉnh tồn kho)',
      'CreateStockAdjustment',
      'Stock adjustment created',
      'StockAdjustment',
      {
        description: `Roles: ${inventoryPermissions.adjustmentWrite.join(', ')}. Records physical inventory count, calculates discrepancy, updates stock and creates movement history.`,
        created: true,
        notFound: 'Item not found',
        conflict: 'Item inactive or adjustment number duplicate',
      },
    ),
  },
  '/inventory/movements': {
    get: readOp('View inventory movements history', 'Movements list', 'InventoryMovement', {
      description: `Roles: ${inventoryPermissions.movementRead.join(', ')}. Complete audit trail of stock increases, decreases and inventory count adjustments.`,
      parameters: [
        pageParam,
        limitParam,
        queryParam('itemId', id),
        queryParam('type', { type: 'string', enum: ['RECEIPT', 'ISSUE', 'ADJUSTMENT'] }),
        ...dateRangeParams,
      ],
      paged: true,
    }),
  },
};

Object.assign(inventorySchemas.InventoryItem.properties, { materialType: ref('MaterialType') });
Object.assign(inventorySchemas.CreateInventoryItem.properties, {
  materialType: ref('MaterialType'),
});
Object.assign(inventorySchemas.UpdateInventoryItem.properties, {
  materialType: ref('MaterialType'),
});
Object.assign(inventorySchemas.StockReceipt.properties, {
  paymentTracking: { type: 'string', enum: ['TRACKED', 'UNRECONCILED'] },
});
Object.assign(inventorySchemas.CreateStockReceipt.properties, {
  initialPayment: ref('SupplierPaymentInput'),
});
Object.assign(inventorySchemas.StockIssue.properties, {
  housekeepingCompletionId: { type: 'string', nullable: true },
});
