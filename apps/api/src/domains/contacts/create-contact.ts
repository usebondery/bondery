import type { Prisma } from "@bondery/db";
import { detachPromise } from "@bondery/helpers/async";
import type { Contact, CreateContactInput as CreateContactPayload } from "@bondery/schemas";
import { loadEnrichedContact } from "../../lib/contacts/enrichment.js";
import { conflict, internal } from "../../lib/platform/errors/http-errors.js";
import { type SyncedWrite, withSyncedWriteResult } from "../../lib/sync/synced-write.js";
import { maybeCaptureActivation } from "../../services/analytics/maybe-capture-activation.js";
import { runAfterCommit } from "../_shared/after-commit.js";
import { type DomainContext, DomainError } from "../_shared/context.js";
import { isUniqueViolation } from "../_shared/prisma-helpers.js";
import { captureCurrentSyncTxid } from "../_shared/with-txid.js";
import {
  type PreparedContactPatch,
  prepareContactPatch,
  writeContactPatch,
} from "./apply-contact-patch.js";

interface CreateContactDomainInput extends CreateContactPayload {
  id?: string;
}

interface PreparedContactCreate {
  ctx: DomainContext;
  data: Omit<Prisma.PeopleUncheckedCreateInput, "userId">;
  patch: PreparedContactPatch | null;
}

const CREATE_INSERT_KEYS = new Set(["id", "firstName", "lastName", "middleName"]);

export type { CreateContactDomainInput, PreparedContactCreate };

export function contactCreateHasExtras(input: CreateContactDomainInput): boolean {
  return Object.entries(input).some(
    ([key, value]) => !CREATE_INSERT_KEYS.has(key) && value !== undefined,
  );
}

/** The part of a create that runs before the transaction: validation and geocoding. */
export async function prepareCreateContact(
  ctx: DomainContext,
  input: CreateContactDomainInput,
): Promise<PreparedContactCreate> {
  const { id, ...writable } = input;
  return {
    ctx,
    data: {
      ...(id ? { id } : {}),
      firstName: input.firstName.trim(),
      ...(input.lastInteraction ? { lastInteraction: new Date(input.lastInteraction) } : {}),
      myself: false,
      ...(input.lastName && input.lastName.trim().length > 0
        ? { lastName: input.lastName.trim() }
        : {}),
      ...(input.middleName && input.middleName.trim().length > 0
        ? { middleName: input.middleName.trim() }
        : {}),
    },
    patch: contactCreateHasExtras(input) ? await prepareContactPatch(ctx, writable) : null,
  };
}

/** Writes a prepared contact on the transaction of `sw`. */
export async function writeCreateContact(
  sw: SyncedWrite,
  prepared: PreparedContactCreate,
): Promise<{ contact: Contact; personId: string; txid: string }> {
  const { ctx, data, patch } = prepared;

  const { id: personId } = await sw.db.people.create({
    data: { ...data, userId: sw.userId },
    select: { id: true },
  });
  sw.touch("people", [personId]);

  if (patch) {
    await writeContactPatch(sw, personId, patch);
  }

  const contact = await loadEnrichedContact(sw.db, sw.userId, personId, undefined, ctx.log);
  if (!contact) {
    throw internal("contact_contact_was_created_but_could_not_be_rel");
  }

  runAfterCommit({ ...ctx, db: sw.db }, (committedCtx) =>
    detachPromise(maybeCaptureActivation(committedCtx, "first_contact")),
  );

  return { contact, personId, txid: await captureCurrentSyncTxid(sw.db) };
}

/** The error of a failed create, after its rollback. `id` is the one the client chose. */
export function toCreateContactError(error: unknown, id: string | undefined): DomainError {
  if (error instanceof DomainError) {
    return error;
  }
  // The person id is the only unique value of a create that the client chooses.
  if (id && isUniqueViolation(error)) {
    return conflict("Contact already exists", "conflict", error);
  }
  return internal("contact_failed", error);
}

export async function createContact(
  ctx: DomainContext,
  input: CreateContactDomainInput,
): Promise<{ data: { contact: Contact; personId: string }; txid: string; serverSequence: number }> {
  const prepared = await prepareCreateContact(ctx, input);

  const { serverSequence, value } = await withSyncedWriteResult(ctx, (sw) =>
    writeCreateContact(sw, prepared),
  ).catch((error: unknown) => {
    throw toCreateContactError(error, input.id);
  });

  return {
    data: { contact: value.contact, personId: value.personId },
    serverSequence: serverSequence ?? 0,
    txid: value.txid,
  };
}
