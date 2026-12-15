import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

import { pgConnectionConfig } from "./connection/database-tls.js";
import { PrismaClient as BasePrismaClient } from "./generated/prisma/client.js";
import { injectCreateIds, runtimeModelsFromPrismaClient } from "./inject-create-ids.js";

const globalForPrisma = globalThis as unknown as {
  pool?: Pool;
};

function resolveDatabaseUrl(): string {
  const databaseUrl = process.env["DATABASE_URL"];
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set");
  }
  return databaseUrl;
}

/** Pool for the Prisma adapter. TLS comes from `DATABASE_SSL_*` (connection/database-tls.ts). */
function createPrismaPool(url: string): Pool {
  return new Pool({ ...pgConnectionConfig(url) });
}

function createPrismaClientFromPool(pool: Pool): BasePrismaClient {
  const adapter = new PrismaPg(pool);
  const base = new BasePrismaClient({ adapter });
  const models = runtimeModelsFromPrismaClient(base);

  // Prisma 7.10 `$extends` + `$allModels` query hooks drop later model
  // delegates from the inferred type (e.g. `passkey`). The extension is
  // query-only, so the public surface stays the generated client.
  return base.$extends({
    query: {
      $allModels: {
        async create({ args, model, query }) {
          args.data = injectCreateIds(args.data, { model, models });
          return query(args);
        },
        async createMany({ args, model, query }) {
          args.data = injectCreateIds(args.data, { model, models });
          return query(args);
        },
        async upsert({ args, model, query }) {
          args.create = injectCreateIds(args.create, { model, models });
          return query(args);
        },
      },
    },
  }) as unknown as BasePrismaClient;
}

type PrismaClient = BasePrismaClient;

let prismaInstance: PrismaClient | null = null;

function ensurePrismaFromEnv(): PrismaClient {
  if (prismaInstance) {
    return prismaInstance;
  }

  const pool = globalForPrisma.pool ?? createPrismaPool(resolveDatabaseUrl());
  return initializePrisma(pool);
}

/**
 * Wire Prisma to an API-owned pool. Call once at boot before any queries.
 */
function initializePrisma(pool: Pool): PrismaClient {
  if (prismaInstance) {
    return prismaInstance;
  }

  globalForPrisma.pool = pool;
  prismaInstance = createPrismaClientFromPool(pool);
  return prismaInstance;
}

export type { PrismaClient };
export { createPrismaPool, initializePrisma };

export function getPrismaPool(): Pool | undefined {
  return globalForPrisma.pool;
}

/**
 * Singleton Prisma client. Lazily initializes from DATABASE_URL when not
 * explicitly wired via initializePrisma (CLI scripts, tests).
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const client = ensurePrismaFromEnv();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
  set(_target, prop, value) {
    const client = ensurePrismaFromEnv();
    Reflect.set(client, prop, value);
    return true;
  },
});

/** @internal Test-only reset. */
export function resetPrismaForTests(): void {
  prismaInstance = null;
  globalForPrisma.pool = undefined;
}

export type { PrismaClient as BasePrismaClient } from "./generated/prisma/client.js";
