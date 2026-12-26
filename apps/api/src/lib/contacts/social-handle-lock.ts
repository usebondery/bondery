import type { Prisma } from "@bondery/db";

type LockClient = {
  $executeRaw: Prisma.TransactionClient["$executeRaw"];
};

/**
 * Transaction-scoped advisory lock for one user, platform, and canonical handle.
 * Callers must take locks in sorted handle order when they lock more than one.
 */
export async function lockSocialHandle(
  db: LockClient,
  userId: string,
  platform: string,
  handle: string,
): Promise<void> {
  await db.$executeRaw`
    SELECT pg_advisory_xact_lock(hashtext(${userId}), hashtext(${`${platform}:${handle}`}))
  `;
}

export async function lockSocialHandles(
  db: LockClient,
  userId: string,
  platform: string,
  handles: string[],
): Promise<void> {
  const unique = [...new Set(handles)].sort((left, right) => left.localeCompare(right));
  for (const handle of unique) {
    await lockSocialHandle(db, userId, platform, handle);
  }
}
