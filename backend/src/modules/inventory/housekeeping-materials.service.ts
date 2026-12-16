import { createHash } from 'node:crypto';
import {
  Prisma,
  type HousekeepingTask,
  type PrismaClient,
} from '../../generated/prisma/client.js';
import { AppError } from '../../shared/errors/app-error.js';
import { operationsTransaction } from '../operations/operations.repository.js';
import { allowed, assignedActor, cleaners, managers } from '../operations/operations.shared.js';
import { postStockIssue } from './inventory-posting.js';
import { PrismaInventoryRepository } from './inventory.repository.js';
import type { InventoryScope } from './inventory.types.js';
import { completeMaterialsBody, type CompleteMaterialsInput } from './supply-workflow.schema.js';

const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const money = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value).toFixed(2);
const fail = (code: string, message: string): never => {
  throw new AppError(409, code, message);
};

const itemSelect = {
  id: true,
  code: true,
  name: true,
  unit: true,
  currentStock: true,
  isActive: true,
  materialType: true,
  description: true,
} as const;

const materialLines = (lines: { itemId: string; quantity: string }[]) => {
  const totals = new Map<string, Prisma.Decimal>();
  for (const line of lines)
    totals.set(line.itemId, (totals.get(line.itemId) ?? new Prisma.Decimal(0)).add(line.quantity));
  return [...totals]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([itemId, quantity]) => ({ itemId, quantity: quantity.toFixed(2) }));
};

export class HousekeepingMaterialsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly tx?: Prisma.TransactionClient,
  ) {}

  private get db() {
    return this.tx ?? this.prisma;
  }

  private write<T>(hotelId: bigint, action: (service: HousekeepingMaterialsService) => Promise<T>) {
    if (this.tx) return action(this);
    return operationsTransaction(this.prisma, hotelId, (tx) =>
      action(new HousekeepingMaterialsService(this.prisma, tx)),
    );
  }

  private read<T>(action: (service: HousekeepingMaterialsService) => Promise<T>) {
    if (this.tx) return action(this);
    return this.prisma.$transaction(
      (tx) => action(new HousekeepingMaterialsService(this.prisma, tx)),
      { isolationLevel: 'RepeatableRead' },
    );
  }

  private async validateConsumables(scope: InventoryScope, materials: { itemId: string }[]) {
    const ids = [...new Set(materials.map((row) => row.itemId))].map(BigInt);
    const items = await this.db.inventoryItem.findMany({
      where: { hotelId: scope.hotelId, id: { in: ids } },
      select: itemSelect,
    });
    if (items.length !== ids.length)
      throw new AppError(404, 'ITEM_NOT_FOUND', 'Material not found in this hotel');
    if (items.some((item) => !item.isActive || item.materialType !== 'CONSUMABLE'))
      fail('MATERIAL_NOT_CONSUMABLE', 'Choose active consumable materials');
  }

  private completionHash(scope: InventoryScope, taskId: bigint, input: CompleteMaterialsInput) {
    return hash({
      actorId: String(scope.actorId),
      taskId: String(taskId),
      workToken: input.workToken,
      materials: materialLines(input.materials),
      reason: input.noMaterialsReason ?? null,
      notes: input.notes ?? null,
      ...(input.preparedAdults != null
        ? { preparedAdults: input.preparedAdults, preparedChildren: input.preparedChildren }
        : {}),
    });
  }

  async presets(scope: InventoryScope, roomTypeId: bigint) {
    allowed(scope, [...managers, 'HOUSEKEEPING']);
    return this.read(async (service) => {
      const type = await service.db.roomType.findFirst({
        where: { hotelId: scope.hotelId, id: roomTypeId },
      });
      if (!type) throw new AppError(404, 'ROOM_TYPE_NOT_FOUND', 'Room type not found');
      const materials = await service.db.housekeepingMaterialPreset.findMany({
        where: { hotelId: scope.hotelId, roomTypeId },
        include: { item: { select: itemSelect } },
        orderBy: { id: 'asc' },
      });
      const reusableItems = await service.db.inventoryItem.findMany({
        where: { hotelId: scope.hotelId, isActive: true, materialType: 'REUSABLE' },
        select: itemSelect,
        orderBy: { name: 'asc' },
      });
      return {
        roomTypeId,
        roomType: {
          id: type.id,
          code: type.code,
          name: type.name,
          maxAdults: type.maxAdults,
          maxChildren: type.maxChildren,
        },
        reusableItems: reusableItems.map((item) => ({
          ...item,
          currentStock: money(item.currentStock),
        })),
        materials: materials.map((row) => ({
          itemId: row.itemId,
          quantity: money(row.quantity),
          usageBasis: row.usageBasis,
          item: { ...row.item, currentStock: money(row.item.currentStock) },
        })),
      };
    });
  }

  async setPresets(
    scope: InventoryScope,
    roomTypeId: bigint,
    materials: { itemId: string; quantity: string; usageBasis?: 'PER_GUEST' | 'PER_ROOM' }[],
  ) {
    allowed(scope, managers);
    return this.write(scope.hotelId, async (service) => {
      await service.presets(scope, roomTypeId);
      if (new Set(materials.map((row) => row.itemId)).size !== materials.length)
        throw new AppError(422, 'DUPLICATE_MATERIAL', 'Choose each material once');
      await service.validateConsumables(scope, materials);
      await service.db.housekeepingMaterialPreset.deleteMany({
        where: { hotelId: scope.hotelId, roomTypeId },
      });
      if (materials.length)
        await service.db.housekeepingMaterialPreset.createMany({
          data: materials.map((row) => ({
            hotelId: scope.hotelId,
            roomTypeId,
            itemId: BigInt(row.itemId),
            quantity: row.quantity,
            usageBasis: row.usageBasis ?? 'PER_ROOM',
          })),
        });
      return service.presets(scope, roomTypeId);
    });
  }

  async taskMaterials(scope: InventoryScope, taskId: bigint) {
    allowed(scope, cleaners);
    return this.read(async (service) => {
      const task = await service.db.housekeepingTask.findFirst({
        where: { hotelId: scope.hotelId, id: taskId },
        include: { room: true },
      });
      if (!task || (scope.role === 'HOUSEKEEPING' && task.assignedTo !== scope.actorId))
        throw new AppError(404, 'HOUSEKEEPING_TASK_NOT_FOUND', 'Task not found');
      const presets = await service.presets(scope, task.room.roomTypeId);
      const history = await service.db.housekeepingMaterialCompletion.findMany({
        where: { hotelId: scope.hotelId, taskId },
        orderBy: { id: 'asc' },
        include: {
          actor: { select: { id: true, fullName: true } },
          stockIssue: { include: { items: { include: { item: { select: itemSelect } } } } },
        },
      });
      return {
        taskId,
        workToken: task.workToken,
        ...presets,
        preparation: {
          adults: presets.roomType.maxAdults,
          children: 0,
          source: 'ROOM_TYPE_STANDARD',
        },
        materials: presets.materials.map((line) => ({
          ...line,
          presetQuantity: line.quantity,
          quantity: money(
            new Prisma.Decimal(line.quantity).mul(
              line.usageBasis === 'PER_GUEST' ? presets.roomType.maxAdults : 1,
            ),
          ),
        })),
        history: history.map((row) => ({
          id: row.id,
          createdAt: row.createdAt,
          actor: row.actor,
          noMaterialsReason: row.noMaterialsReason,
          preparedAdults: row.preparedAdults,
          preparedChildren: row.preparedChildren,
          stockIssueId: row.stockIssue?.id ?? null,
          issueNumber: row.stockIssue?.issueNumber ?? null,
          materials:
            row.stockIssue?.items.map((line) => ({
              itemId: line.itemId,
              quantity: money(line.quantity),
              item: { ...line.item, currentStock: money(line.item.currentStock) },
            })) ?? [],
        })),
      };
    });
  }

  async replayCompletion(
    scope: InventoryScope,
    task: HousekeepingTask,
    input: CompleteMaterialsInput,
  ) {
    const previous = await this.db.housekeepingMaterialCompletion.findUnique({
      where: { hotelId_workToken: { hotelId: scope.hotelId, workToken: input.workToken } },
    });
    if (!previous) return false;
    assignedActor(scope, task.assignedTo);
    if (
      previous.taskId !== task.id ||
      previous.requestHash !== this.completionHash(scope, task.id, input)
    )
      fail(
        'IDEMPOTENCY_CONFLICT',
        'This cleaning attempt was already submitted with different materials',
      );
    return true;
  }

  async recordCompletion(
    scope: InventoryScope,
    task: HousekeepingTask,
    raw: CompleteMaterialsInput,
  ) {
    if (!this.tx) throw new Error('Cleaning materials must share the task transaction');
    const input = completeMaterialsBody.parse(raw);
    if (input.workToken !== task.workToken)
      fail('HOUSEKEEPING_ATTEMPT_CHANGED', 'Refresh the current cleaning attempt');
    const materials = materialLines(input.materials);
    await this.validateConsumables(scope, materials);
    const room = await this.db.room.findFirstOrThrow({
      where: { hotelId: scope.hotelId, id: task.roomId },
      select: { roomNumber: true, roomType: { select: { maxAdults: true, maxChildren: true } } },
    });
    if (
      input.preparedAdults != null &&
      (input.preparedAdults > room.roomType.maxAdults ||
        input.preparedChildren! > room.roomType.maxChildren)
    )
      throw new AppError(
        422,
        'PREPARATION_EXCEEDS_CAPACITY',
        'Preparation guest counts exceed room capacity',
      );
    const completion = await this.db.housekeepingMaterialCompletion.create({
      data: {
        hotelId: scope.hotelId,
        taskId: task.id,
        actorId: scope.actorId,
        workToken: input.workToken,
        requestHash: this.completionHash(scope, task.id, input),
        noMaterialsReason: input.noMaterialsReason ?? null,
        preparedAdults: input.preparedAdults ?? null,
        preparedChildren: input.preparedChildren ?? null,
      },
    });
    if (materials.length)
      await postStockIssue(
        new PrismaInventoryRepository(this.prisma, this.tx),
        scope,
        {
          items: materials,
          department: 'HOUSEKEEPING',
          purpose: `Dọn phòng ${room.roomNumber} · Nhiệm vụ #${task.id}`,
          notes: input.notes,
        },
        completion.id,
      );
  }
}
