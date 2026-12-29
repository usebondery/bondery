import { type PrismaClient, prisma } from "@bondery/db";
import { runInTransaction } from "../sync/run-in-transaction.js";

/** The address-book row a maintenance job holds. */
interface LockedAddressBook {
  id: string;
  projectionVersion: number;
  rebuildHead: bigint | null;
  reconciledThrough: bigint;
  revision: bigint;
}

interface LockedAddressBookRow {
  id: string;
  projection_version: number;
  rebuild_head: bigint | null;
  reconciled_through: bigint;
  revision: bigint;
}

/** Thrown when the address-book row stays locked for longer than the lock timeout. */
class AddressBookLockTimeoutError extends Error {
  constructor(userId: string, options?: ErrorOptions) {
    super(`Address book of user ${userId} stayed locked`, options);
    this.name = "AddressBookLockTimeoutError";
  }
}

/** SQLSTATE 55P03 (`lock_not_available`) is what `lock_timeout` raises. */
function isLockTimeout(error: unknown): boolean {
  const text = error instanceof Error ? `${error.message} ${JSON.stringify(error)}` : "";
  return text.includes("55P03") || text.includes("lock timeout");
}

/**
 * Runs `work` in one transaction that holds `FOR UPDATE` on the user's address-book row. Unlike
 * the request path, which skips a busy row, a job waits for the lock for up to `lockTimeoutMs`.
 * The same lock serializes every revision write, so `work` may fold cards and move the revision.
 *
 * @returns Null when the user has no address book.
 * @throws AddressBookLockTimeoutError when the lock stays busy.
 */
async function withAddressBookLock<T>(
  userId: string,
  options: { lockTimeoutMs: number; transactionTimeoutMs: number },
  work: (tx: PrismaClient, book: LockedAddressBook) => Promise<T>,
): Promise<T | null> {
  try {
    return await runInTransaction(
      prisma,
      async (tx) => {
        const lockTimeout = `${options.lockTimeoutMs}ms`;
        await tx.$executeRaw`SELECT set_config('lock_timeout', ${lockTimeout}, true)`;
        const [row] = await tx.$queryRaw<LockedAddressBookRow[]>`
          SELECT id, revision, reconciled_through, projection_version, rebuild_head
          FROM carddav_address_books
          WHERE user_id = ${userId}::uuid
          FOR UPDATE
        `;
        if (!row) {
          return null;
        }
        // The timeout covered only the wait for this lock.
        await tx.$executeRaw`SELECT set_config('lock_timeout', '0', true)`;
        return work(tx, {
          id: row.id,
          projectionVersion: row.projection_version,
          rebuildHead: row.rebuild_head,
          reconciledThrough: row.reconciled_through,
          revision: row.revision,
        });
      },
      { maxWaitMs: 5000, timeoutMs: options.transactionTimeoutMs },
    );
  } catch (error) {
    if (isLockTimeout(error)) {
      throw new AddressBookLockTimeoutError(userId, { cause: error });
    }
    throw error;
  }
}

export type { LockedAddressBook };
export { AddressBookLockTimeoutError, isLockTimeout, withAddressBookLock };
