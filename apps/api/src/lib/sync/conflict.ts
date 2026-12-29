import type { PrismaClient } from "@bondery/db";
import { DomainError } from "../../domains/_shared/context.js";
import { loadEnrichedContact } from "../contacts/enrichment.js";

export class SyncConflictError extends DomainError {
  readonly serverContact: NonNullable<Awaited<ReturnType<typeof loadEnrichedContact>>>;

  constructor(
    message: string,
    serverContact: NonNullable<Awaited<ReturnType<typeof loadEnrichedContact>>>,
  ) {
    super(message, 409, "sync_conflict");
    this.name = "SyncConflictError";
    this.serverContact = serverContact;
  }
}

/**
 * Locks the person until the transaction ends, then refuses an edit that started from an older
 * version. Without the lock, two parallel edits both pass the comparison.
 */
export async function checkContactUpdateConflict(
  db: PrismaClient,
  userId: string,
  personId: string,
  baseUpdatedAt: string | undefined,
): Promise<void> {
  const [person] = await db.$queryRaw<{ updated_at: Date }[]>`
    SELECT updated_at FROM people
    WHERE id = ${personId}::uuid AND user_id = ${userId}::uuid
    FOR UPDATE
  `;

  if (!person) {
    throw new DomainError("Contact not found", 404, "contact_not_found");
  }

  if (!baseUpdatedAt) {
    return;
  }

  const serverUpdatedAt = person.updated_at.toISOString();

  const baseMs = Date.parse(baseUpdatedAt);
  const serverMs = Date.parse(serverUpdatedAt);

  if (Number.isNaN(baseMs) || Number.isNaN(serverMs)) {
    return;
  }

  if (serverMs > baseMs) {
    const serverContact = await loadEnrichedContact(db, userId, personId);
    if (!serverContact) {
      throw new DomainError("Contact not found", 404, "contact_not_found");
    }
    throw new SyncConflictError("Contact was modified on another device", serverContact);
  }
}
