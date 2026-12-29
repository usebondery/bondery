import type { Contact, UpdateContactInput } from "@bondery/schemas";
import { loadEnrichedContact } from "../../lib/contacts/enrichment.js";
import { internal } from "../../lib/platform/errors/http-errors.js";
import { checkContactUpdateConflict } from "../../lib/sync/conflict.js";
import { type SyncedWrite, withSyncedWriteResult } from "../../lib/sync/synced-write.js";
import { runAfterCommit } from "../_shared/after-commit.js";
import { type DomainContext, DomainError } from "../_shared/context.js";
import { captureCurrentSyncTxid } from "../_shared/with-txid.js";
import {
  type PreparedContactPatch,
  prepareContactPatch,
  writeContactPatch,
} from "./apply-contact-patch.js";
import {
  patchAffectsMergeRecommendations,
  scheduleMergeRecommendationsRefresh,
} from "./merge-recommendations.js";

export interface UpdateContactDomainInput {
  baseUpdatedAt?: string;
  patch: UpdateContactInput;
  personId: string;
}

export interface PreparedContactUpdate {
  baseUpdatedAt: string | undefined;
  ctx: DomainContext;
  patch: PreparedContactPatch;
  personId: string;
  refreshRecommendations: boolean;
}

/** The part of an update that runs before the transaction: validation and geocoding. */
export async function prepareUpdateContact(
  ctx: DomainContext,
  input: UpdateContactDomainInput,
): Promise<PreparedContactUpdate> {
  return {
    baseUpdatedAt: input.baseUpdatedAt,
    ctx,
    patch: await prepareContactPatch(ctx, input.patch),
    personId: input.personId,
    refreshRecommendations: patchAffectsMergeRecommendations(input.patch),
  };
}

/** Writes a prepared update on the transaction of `sw`. */
export async function writeUpdateContact(
  sw: SyncedWrite,
  prepared: PreparedContactUpdate,
): Promise<{ contact: Contact; personId: string; txid: string }> {
  const { baseUpdatedAt, ctx, patch, personId, refreshRecommendations } = prepared;

  await checkContactUpdateConflict(sw.db, sw.userId, personId, baseUpdatedAt);
  await writeContactPatch(sw, personId, patch);

  const contact = await loadEnrichedContact(sw.db, sw.userId, personId, undefined, ctx.log);
  if (!contact) {
    throw new DomainError("Contact not found", 404, "contact_not_found");
  }

  if (refreshRecommendations) {
    runAfterCommit({ ...ctx, db: sw.db }, scheduleMergeRecommendationsRefresh);
  }

  return { contact, personId, txid: await captureCurrentSyncTxid(sw.db) };
}

export async function updateContact(
  ctx: DomainContext,
  input: UpdateContactDomainInput,
): Promise<{ data: { contact: Contact; personId: string }; txid: string; serverSequence: number }> {
  const prepared = await prepareUpdateContact(ctx, input);

  const { serverSequence, value } = await withSyncedWriteResult(ctx, (sw) =>
    writeUpdateContact(sw, prepared),
  ).catch((error: unknown) => {
    if (error instanceof DomainError) {
      throw error;
    }
    throw internal("contact_failed", error);
  });

  return {
    data: { contact: value.contact, personId: value.personId },
    serverSequence: serverSequence ?? 0,
    txid: value.txid,
  };
}
