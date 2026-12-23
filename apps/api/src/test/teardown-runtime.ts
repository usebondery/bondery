import { after } from "node:test";
import { getPrismaPool, resetPrismaForTests } from "@bondery/db";
import type { Pool } from "pg";

import { shutdownRedis } from "../lib/data/redis.js";

async function waitForIdlePool(pool: Pool): Promise<void> {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (pool.waitingCount === 0 && pool.idleCount === pool.totalCount) {
      return;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 25);
    });
  }
}

after(async () => {
  await shutdownRedis();
  const pool = getPrismaPool();
  if (!pool) {
    return;
  }
  await waitForIdlePool(pool);
  await pool.end();
  resetPrismaForTests();
});
