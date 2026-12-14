import { generateId } from "@bondery/helpers/ids";
import type { RuntimeDataModel } from "@prisma/client/runtime/client";

/**
 * Inject a UUIDv7 `id` when the Prisma model has one scalar field named `id`.
 * Relation writes use the runtime data model to name the target model.
 */

type CreateIdModels = RuntimeDataModel["models"];

type CreateIdContext = {
  model: string;
  models: CreateIdModels;
};

type PrismaClientWithRuntimeDataModel = {
  _runtimeDataModel: RuntimeDataModel;
};

type PrismaWrite = Record<string, unknown> & {
  connectOrCreate?: unknown;
  create?: unknown;
  createMany?: PrismaWrite;
  data?: unknown;
  id?: unknown;
  upsert?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPrismaWrite(value: unknown): value is PrismaWrite {
  return isRecord(value);
}

function isPrismaClientWithRuntimeDataModel(
  client: object,
): client is PrismaClientWithRuntimeDataModel {
  return "_runtimeDataModel" in client;
}

function modelHasSingleId(model: CreateIdModels[string] | undefined): boolean {
  if (!model) {
    return false;
  }
  let count = 0;
  for (const field of model.fields) {
    if (field.kind === "scalar" && field.name === "id") {
      count += 1;
    }
  }
  return count === 1;
}

function relationTargets(model: CreateIdModels[string]): Map<string, string> {
  const targets = new Map<string, string>();
  for (const field of model.fields) {
    if (field.kind === "object") {
      targets.set(field.name, field.type);
    }
  }
  return targets;
}

function injectNestedCreate(value: unknown, mapCreate: (create: unknown) => unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => injectNestedCreate(item, mapCreate));
  }
  if (!isPrismaWrite(value) || !("create" in value)) {
    return value;
  }
  return {
    ...value,
    create: mapCreate(value.create),
  };
}

function injectRelationInput(value: unknown, targetModel: string, models: CreateIdModels): unknown {
  if (!isPrismaWrite(value)) {
    return value;
  }
  const result: PrismaWrite = { ...value };
  const injectChild = (child: unknown): unknown =>
    injectCreateIds(child, { model: targetModel, models });

  if ("create" in result) {
    result.create = injectChild(result.create);
  }
  if (isPrismaWrite(result.createMany)) {
    const { createMany } = result;
    result.createMany = {
      ...createMany,
      data: injectChild(createMany.data),
    };
  }
  if ("connectOrCreate" in result) {
    result.connectOrCreate = injectNestedCreate(result.connectOrCreate, injectChild);
  }
  if ("upsert" in result) {
    result.upsert = injectNestedCreate(result.upsert, injectChild);
  }
  return result;
}

function injectRecord(
  record: Record<string, unknown>,
  context: CreateIdContext,
): Record<string, unknown> {
  const model = context.models[context.model];
  if (!model) {
    return record;
  }

  const targets = relationTargets(model);
  const result: PrismaWrite = {};
  for (const [key, value] of Object.entries(record)) {
    const targetModel = targets.get(key);
    if (targetModel !== undefined && isRecord(value)) {
      result[key] = injectRelationInput(value, targetModel, context.models);
      continue;
    }
    result[key] = value;
  }

  if (modelHasSingleId(model) && (result.id === undefined || result.id === null)) {
    result.id = generateId();
  }
  return result;
}

function injectCreateIds<T>(data: T, context: CreateIdContext): T {
  if (Array.isArray(data)) {
    return data.map((row) => injectCreateIds(row, context)) as T;
  }
  if (!isRecord(data)) {
    return data;
  }
  return injectRecord(data, context) as T;
}

function runtimeModelsFromPrismaClient(client: object): CreateIdModels {
  if (!isPrismaClientWithRuntimeDataModel(client)) {
    throw new Error("Prisma client is missing _runtimeDataModel");
  }
  return client._runtimeDataModel.models;
}

export type { CreateIdContext, CreateIdModels };
export { injectCreateIds, runtimeModelsFromPrismaClient };
