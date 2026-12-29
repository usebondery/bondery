import { Prisma } from "@bondery/db";
import type { SyncMutation, SyncPushAppliedResult, SyncPushResult } from "@bondery/schemas/sync";
import { type DomainContext, DomainError } from "../../domains/_shared/context.js";
import {
  prepareCreateContact,
  toCreateContactError,
  writeCreateContact,
} from "../../domains/contacts/create-contact.js";
import {
  addContactTag,
  deleteContact,
  removeContactTag,
  replaceImportantDates,
} from "../../domains/contacts/index.js";
import { prepareUpdateContact, writeUpdateContact } from "../../domains/contacts/update-contact.js";
import {
  addGroupMembers,
  createGroup,
  deleteGroup,
  removeGroupMembers,
  updateGroup,
} from "../../domains/groups/index.js";
import { createTag, deleteTag, updateTag } from "../../domains/tags/index.js";
import { SyncConflictError } from "./conflict.js";
import { withSyncedWriteResult } from "./synced-write.js";

/** SQLSTATE classes that the data of a request causes: "data exception" and "limit exceeded". */
const PAYLOAD_SQLSTATE_CLASSES = ["22", "54"];

type Written = { data: unknown; serverSequence: number; txid: string };

/** Applies one prepared mutation on `ctx.db`, which is a `withSyncedWrite` transaction. */
type ApplyMutation = (ctx: DomainContext) => Promise<SyncPushAppliedResult>;

function applied(mutationId: string, written: Written): SyncPushAppliedResult {
  const { data, serverSequence, txid } = written;
  return { data, id: mutationId, serverSequence, status: "applied", txid };
}

async function runMutation(ctx: DomainContext, mutation: SyncMutation): Promise<Written> {
  switch (mutation.type) {
    case "contact.delete": {
      const { txid, serverSequence } = await deleteContact(ctx, mutation.entityId);
      return { data: { deletedId: mutation.entityId }, serverSequence, txid };
    }
    case "contact.replaceImportantDates": {
      const { data, txid, serverSequence } = await replaceImportantDates(
        ctx,
        mutation.entityId,
        mutation.payload.dates,
      );
      return { data: { dates: data.dates }, serverSequence, txid };
    }
    case "contact.addTag": {
      const { data, txid, serverSequence } = await addContactTag(
        ctx,
        mutation.entityId,
        mutation.payload.tagId,
      );
      return { data: { tag: data.tag }, serverSequence, txid };
    }
    case "contact.removeTag": {
      const { txid, serverSequence } = await removeContactTag(
        ctx,
        mutation.entityId,
        mutation.payload.tagId,
      );
      return {
        data: { personId: mutation.entityId, tagId: mutation.payload.tagId },
        serverSequence,
        txid,
      };
    }
    case "group.create": {
      const { data, txid, serverSequence } = await createGroup(ctx, mutation.payload);
      return { data: { group: data.group }, serverSequence, txid };
    }
    case "group.update": {
      const { data, txid, serverSequence } = await updateGroup(
        ctx,
        mutation.entityId,
        mutation.payload,
      );
      return { data: { group: data.group }, serverSequence, txid };
    }
    case "group.delete": {
      const { txid, serverSequence } = await deleteGroup(ctx, mutation.entityId);
      return { data: { deletedId: mutation.entityId }, serverSequence, txid };
    }
    case "group.addMembers":
      return addGroupMembers(ctx, mutation.entityId, mutation.payload.personIds);
    case "group.removeMembers":
      return removeGroupMembers(ctx, mutation.entityId, mutation.payload.personIds);
    case "tag.create": {
      const { data, txid, serverSequence } = await createTag(ctx, mutation.payload);
      return { data: { tag: data.tag }, serverSequence, txid };
    }
    case "tag.update": {
      const { data, txid, serverSequence } = await updateTag(
        ctx,
        mutation.entityId,
        mutation.payload,
      );
      return { data: { tag: data.tag }, serverSequence, txid };
    }
    case "tag.delete": {
      const { txid, serverSequence } = await deleteTag(ctx, mutation.entityId);
      return { data: { deletedId: mutation.entityId }, serverSequence, txid };
    }
    default:
      throw new DomainError("Unknown mutation type", 400, "bad_request");
  }
}

/**
 * Does the outside work of a mutation, such as geocoding, before any transaction opens, and
 * returns the database part. Errors are thrown, so that the transaction rolls back.
 */
async function prepareSyncMutation(
  ctx: DomainContext,
  mutation: SyncMutation,
): Promise<ApplyMutation> {
  if (mutation.type === "contact.create") {
    const prepared = await prepareCreateContact(ctx, mutation.payload);
    return async (txCtx) => {
      const { serverSequence, value } = await withSyncedWriteResult(txCtx, (sw) =>
        writeCreateContact(sw, prepared),
      ).catch((error: unknown) => {
        throw toCreateContactError(error, mutation.payload.id);
      });
      return applied(mutation.id, {
        data: { contact: value.contact },
        serverSequence: serverSequence ?? 0,
        txid: value.txid,
      });
    };
  }

  if (mutation.type === "contact.update") {
    const prepared = await prepareUpdateContact(ctx, {
      baseUpdatedAt: mutation.baseUpdatedAt,
      patch: mutation.payload,
      personId: mutation.entityId,
    });
    return async (txCtx) => {
      const { serverSequence, value } = await withSyncedWriteResult(txCtx, (sw) =>
        writeUpdateContact(sw, prepared),
      );
      return applied(mutation.id, {
        data: { contact: value.contact },
        serverSequence: serverSequence ?? 0,
        txid: value.txid,
      });
    };
  }

  return async (txCtx) => applied(mutation.id, await runMutation(txCtx, mutation));
}

/**
 * True when Postgres refused a value of the request. The same request fails the same way every
 * time, so a 5xx would block the outbox of the phone for ever.
 */
function isPayloadFault(error: unknown): boolean {
  const cause = error instanceof DomainError ? error.cause : error;
  if (!(cause instanceof Prisma.PrismaClientKnownRequestError)) {
    return false;
  }
  // Prisma does not set `meta` on every known error. A throw here would hide the real error.
  const meta = cause.meta as
    | { driverAdapterError?: { cause?: { originalCode?: string } } }
    | undefined;
  const sqlState = meta?.driverAdapterError?.cause?.originalCode ?? "";
  return PAYLOAD_SQLSTATE_CLASSES.some((prefix) => sqlState.startsWith(prefix));
}

/**
 * The result for a fault of the client, or null for a server fault. The caller rethrows that
 * one: the answer is then 5xx, and the phone keeps the change and sends it again.
 */
function resultFromCaughtSyncMutation(
  mutationId: string,
  error: unknown,
): { result: SyncPushResult } | null {
  if (error instanceof SyncConflictError) {
    return {
      result: {
        error: error.message,
        id: mutationId,
        server: { contact: error.serverContact },
        status: "conflict",
      },
    };
  }

  if (error instanceof DomainError && error.statusCode < 500) {
    return {
      result: {
        code: error.code,
        error: error.message,
        id: mutationId,
        status: "rejected",
      },
    };
  }

  if (isPayloadFault(error)) {
    return {
      result: {
        code: "bad_request",
        error: "The database cannot store a value of this change",
        id: mutationId,
        status: "rejected",
      },
    };
  }

  return null;
}

export { prepareSyncMutation, resultFromCaughtSyncMutation };
