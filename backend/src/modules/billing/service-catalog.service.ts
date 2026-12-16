import type { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../shared/errors/app-error.js';
import { pageResult } from '../../shared/validation/room-input.js';
import { serviceDto } from './billing.mapper.js';
import { createServiceBody, updateServiceBody } from './billing.schema.js';
import type {
  BillingRepository,
  BillingScope,
  CreateServiceInput,
  ServiceQuery,
  UpdateServiceInput,
} from './billing.types.js';

export class ServiceCatalogService {
  constructor(private readonly repository: BillingRepository) {}

  async listServices(scope: BillingScope, query: ServiceQuery) {
    return this.repository.snapshot(async (r) => {
      const result = await r.services(scope.hotelId, query);
      return pageResult(result.items.map(serviceDto), result.total, query);
    });
  }

  async getService(scope: BillingScope, id: bigint) {
    const row = await this.repository.service(scope.hotelId, id);
    if (!row) throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service not found');
    return serviceDto(row);
  }

  async createService(scope: BillingScope, raw: CreateServiceInput) {
    const input = createServiceBody.parse(raw);
    return this.repository.write(scope.hotelId, async (r) => {
      if (await r.serviceCode(scope.hotelId, input.code))
        throw new AppError(409, 'SERVICE_CODE_EXISTS', 'Service code already exists');
      const row = await r.createService({
        ...input,
        description: input.description ?? null,
        isActive: input.isActive ?? true,
        hotelId: scope.hotelId,
      });
      await r.audit(scope, 'SERVICE_CREATED', row.id);
      return serviceDto(row);
    });
  }

  async updateService(scope: BillingScope, id: bigint, raw: UpdateServiceInput) {
    const input = updateServiceBody.parse(raw);
    return this.repository.write(scope.hotelId, async (r) => {
      if (!(await r.service(scope.hotelId, id)))
        throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service not found');
      if (input.code && (await r.serviceCode(scope.hotelId, input.code, id)))
        throw new AppError(409, 'SERVICE_CODE_EXISTS', 'Service code already exists');
      const data: Prisma.ServiceUncheckedUpdateInput = {};
      if (input.code !== undefined) data.code = input.code;
      if (input.name !== undefined) data.name = input.name;
      if (input.unit !== undefined) data.unit = input.unit;
      if (input.price !== undefined) data.price = input.price;
      if (input.description !== undefined) data.description = input.description;
      if (input.isActive !== undefined) data.isActive = input.isActive;
      const row = await r.updateService(scope.hotelId, id, data);
      await r.audit(scope, 'SERVICE_UPDATED', id);
      return serviceDto(row);
    });
  }
}
