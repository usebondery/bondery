import { createPrismaPool, initializePrisma } from "@bondery/db";
import { isFeatureSwitchedOn } from "@bondery/helpers/features";
import type { Pool } from "pg";

import { bindDatabaseUrl, requireDatabaseUrl } from "../data/database-url.js";
import { initPostgres } from "../data/postgres.js";
import { reportDatabaseTls } from "../data/postgres-tls.js";
import { initRedis } from "../data/redis.js";
import { startJobs } from "../jobs/index.js";
import { initEmailTransport } from "../notifications/transporter.js";
import { initObjectStorage } from "../storage/init-storage.js";
import { reportObjectStorageTls } from "../storage/storage-tls.js";
import { initSyncWakeRuntime } from "../sync/wake/index.js";
import { bootStep, bootStepDone, bootStepFail } from "./boot/progress.js";
import type { AppFastifyInstance } from "./fastify-types.js";
import type { RuntimeDeps } from "./runtime-deps.js";
import { shouldSkipLiveRuntimeVerify } from "./runtime-env.js";

function registerPoolShutdown(fastify: AppFastifyInstance, pool: Pool): void {
  fastify.addHook("onClose", async () => {
    await pool.end();
  });
}

/**
 * Eager runtime dependency verification before listen.
 * Order: Postgres → storage → SMTP → Redis → sync wake → pg-boss jobs.
 */
export async function initializeRuntime(fastify: AppFastifyInstance): Promise<RuntimeDeps> {
  const { config, log } = fastify;

  bindDatabaseUrl(config.DATABASE_URL);
  const databaseUrl = requireDatabaseUrl();
  const pool = createPrismaPool(databaseUrl);
  initializePrisma(pool);

  bootStep("Postgres");
  try {
    await initPostgres(log);
    if (!shouldSkipLiveRuntimeVerify()) {
      await reportDatabaseTls(log, pool, databaseUrl);
    }
    bootStepDone("Postgres");
  } catch (error) {
    bootStepFail("Postgres", error as Error);
    throw error;
  }

  bootStep("Object storage");
  try {
    await initObjectStorage(log, {
      accessKeyId: config.BONDERY_PRIVATE_S3_ACCESS_KEY_ID,
      endpoint: config.BONDERY_PRIVATE_S3_ENDPOINT,
      region: config.BONDERY_PRIVATE_S3_REGION,
      secretAccessKey: config.BONDERY_PRIVATE_S3_SECRET_ACCESS_KEY,
    });
    if (!shouldSkipLiveRuntimeVerify()) {
      await reportObjectStorageTls(log, config.BONDERY_PRIVATE_S3_ENDPOINT);
    }
    bootStepDone("Object storage");
  } catch (error) {
    bootStepFail("Object storage", error as Error);
    throw error;
  }

  bootStep("Email (SMTP)");
  try {
    await initEmailTransport(log);
    bootStepDone("Email (SMTP)");
  } catch (error) {
    bootStepFail("Email (SMTP)", error as Error);
    throw error;
  }

  bootStep("Redis");
  let redis: Awaited<ReturnType<typeof initRedis>>;
  try {
    redis = await initRedis(log, config.BONDERY_PRIVATE_REDIS_URL);
    if (!redis.clients) {
      throw new Error("Redis clients unavailable after init");
    }
    bootStepDone("Redis");
  } catch (error) {
    bootStepFail("Redis", error as Error);
    throw error;
  }

  bootStep("Sync wake");
  try {
    await initSyncWakeRuntime(log, redis.clients);
    bootStepDone("Sync wake");
  } catch (error) {
    bootStepFail("Sync wake", error as Error);
    throw error;
  }

  bootStep("Job queue");
  try {
    await startJobs(log, { isCarddavEnabled: isFeatureSwitchedOn("carddav", config) }, databaseUrl);
    bootStepDone("Job queue");
  } catch (error) {
    bootStepFail("Job queue", error as Error);
    throw error;
  }

  registerPoolShutdown(fastify, pool);

  return {
    databaseUrl,
    pool,
    redis: redis.clients,
  };
}
