import { deferSyncWake } from "../../lib/sync/pending-wakes.js";
import type { DomainContext } from "./context.js";
import { domainDb } from "./domain-db.js";

/**
 * Runs `run` once the data it reads is committed. Side effects such as analytics and merge
 * recommendation refreshes read the database after the write. They must not read through a
 * transaction client that has not committed yet or is already closed.
 *
 * - On the client of a `withSyncedWrite` transaction, `run` waits for the commit and receives a
 *   context on the shared client.
 * - Otherwise `run` starts at once with `ctx`.
 */
export function runAfterCommit(ctx: DomainContext, run: (ctx: DomainContext) => void): void {
  const { db: _transactionClient, ...rootContext } = ctx;
  if (!deferSyncWake(domainDb(ctx), () => run(rootContext))) {
    run(ctx);
  }
}

/**
 * Awaits `work` when no transaction is open. Inside a
 * `withSyncedWrite` transaction it waits for the commit instead, so a rollback never leaves the
 * side effect behind. A failure after the commit is logged: the data change already happened.
 */
export async function awaitOrRunAfterCommit(
  ctx: DomainContext,
  work: () => Promise<void>,
  failureMessage: string,
): Promise<void> {
  const deferred = deferSyncWake(domainDb(ctx), () => {
    work().catch((error: unknown) => ctx.log?.error({ err: error }, failureMessage));
  });
  if (!deferred) {
    await work();
  }
}
