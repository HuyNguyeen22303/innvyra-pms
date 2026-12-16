export const BIGINT_ID_PATTERN = '^[1-9][0-9]{0,19}$';
export const POSITIVE_ID_PATTERN = '^[1-9][0-9]*$';

export const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

export const json = (schema: object, example?: object) => ({
  'application/json': { schema, ...(example ? { example } : {}) },
});

export const jsonBody = (schema: object, example?: object) => ({
  required: true,
  content: json(schema, example),
});

export const error = (description: string) => ({ description, content: json(ref('Error')) });

export const timestamp = { type: 'string', format: 'date-time' };

export const unsignedId = { type: 'string', pattern: BIGINT_ID_PATTERN };
export const positiveId = { type: 'string', pattern: POSITIVE_ID_PATTERN };

export const idSchema = (options?: {
  description?: string;
  example?: string;
  pattern?: string;
}) => ({
  type: 'string',
  pattern: options?.pattern ?? BIGINT_ID_PATTERN,
  ...(options?.description !== undefined ? { description: options.description } : {}),
  ...(options?.example !== undefined ? { example: options.example } : {}),
});

export const nullable = <T extends object>(schema: T) => ({ ...schema, nullable: true });

export const strictObject = (
  properties: object,
  required: string[] = Object.keys(properties),
) => ({
  type: 'object',
  additionalProperties: false,
  required,
  properties,
});

export const bearerSecurity = [{ bearerAuth: [] }];
export const platformBearerSecurity = [{ platformBearerAuth: [] }];

export const csrfHeader = {
  name: 'X-CSRF-Protection',
  in: 'header',
  required: true,
  schema: { type: 'string', enum: ['1'], default: '1' },
};

export const csrfHeaderStrict = {
  name: 'X-CSRF-Protection',
  in: 'header',
  required: true,
  schema: { type: 'string', enum: ['1'] },
};

export const csrfHeaderWithDescription = (description: string) => ({
  ...csrfHeader,
  description,
});

export const pathParam = (name: string, schema: object) => ({
  name,
  in: 'path',
  required: true,
  schema,
});

export const idPathParam = (schema: object) => pathParam('id', schema);

export const queryParam = (
  name: string,
  schema: object,
  options?: { required?: boolean; description?: string },
) => ({
  name,
  in: 'query',
  required: options?.required ?? false,
  schema,
  ...(options?.description !== undefined ? { description: options.description } : {}),
});

export const pageParam = queryParam('page', { type: 'integer', minimum: 1, default: 1 });
export const limitParam = queryParam('limit', {
  type: 'integer',
  minimum: 1,
  maximum: 100,
  default: 20,
});

export const envelope = (data: object) => ({
  type: 'object',
  required: ['success', 'message', 'data'],
  properties: {
    success: { type: 'boolean', enum: [true] },
    message: { type: 'string' },
    data,
  },
});

export const strictEnvelope = (data: object) =>
  strictObject({
    success: { type: 'boolean', enum: [true] },
    message: { type: 'string' },
    data,
  });

export const dataEnvelope = (data: object) => ({
  type: 'object',
  required: ['success', 'data'],
  properties: {
    success: { type: 'boolean', enum: [true] },
    data,
  },
});

export const paginationSchema = {
  type: 'object',
  required: ['page', 'limit', 'total', 'totalPages'],
  properties: {
    page: { type: 'integer' },
    limit: { type: 'integer' },
    total: { type: 'integer' },
    totalPages: { type: 'integer' },
  },
};

export const pageEnvelope = (itemSchema: object) =>
  envelope({
    type: 'object',
    required: ['items', 'pagination'],
    properties: {
      items: { type: 'array', items: itemSchema },
      pagination: paginationSchema,
    },
  });

export const strictPage = (schemaName: string) =>
  strictObject({
    items: { type: 'array', items: ref(schemaName) },
    pagination: strictObject({
      page: { type: 'integer' },
      limit: { type: 'integer' },
      total: { type: 'integer' },
      totalPages: { type: 'integer' },
    }),
  });
