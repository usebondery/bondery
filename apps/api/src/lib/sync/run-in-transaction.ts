import type { Prisma, PrismaClient } from "@bondery/db";

/** Interactive transaction limits in milliseconds. Prisma defaults are 2000 and 5000. */
export interface TransactionLimits {
  maxWaitMs?: number;
  timeoutMs?: number;
}

export interface TransactionOptions extends TransactionLimits {
  /**
   * Postgres isolation level. The default is `ReadCommitted`. `RepeatableRead` gives every read
   * in `fn` the same snapshot. Only the call that opens the transaction can set it.
   */
  isolationLevel?: Prisma.TransactionIsolationLevel;
}

/**
 * Run `fn` on one transaction. On the root client this opens a transaction. On a Prisma
 * interactive-transaction client, `$transaction` joins the running transaction (same connection
 * and txid, checked against Postgres on 2026-11-27), so `fn` runs inside the caller's
 * transaction. A test fake without `$transaction` runs `fn` directly. The callback type stays
 * `PrismaClient` because a transaction client only lacks lifecycle methods. The limits apply only
 * when this call opens the transaction.
 *
 * Prisma ignores `isolationLevel` on a joined transaction without an error (checked on
 * 2026-12-29), so this function throws instead. A transaction client has no `$connect`.
 *
 * @throws Error when `isolationLevel` is set and `db` is already in a transaction.
 */
export async function runInTransaction<T>(
  db: PrismaClient,
  fn: (tx: PrismaClient) => Promise<T>,
  options?: TransactionOptions,
): Promise<T> {
  const isolationLevel = options?.isolationLevel;
  if (isolationLevel !== undefined && typeof db.$connect !== "function") {
    throw new Error(
      `runInTransaction cannot use ${isolationLevel}: the client is already in a transaction. Call it on the root client.`,
    );
  }
  if (typeof db.$transaction !== "function") {
    return fn(db);
  }
  return db.$transaction((tx) => fn(tx as unknown as PrismaClient), {
    ...(isolationLevel === undefined ? {} : { isolationLevel }),
    ...(options?.maxWaitMs === undefined ? {} : { maxWait: options.maxWaitMs }),
    ...(options?.timeoutMs === undefined ? {} : { timeout: options.timeoutMs }),
  });
}
