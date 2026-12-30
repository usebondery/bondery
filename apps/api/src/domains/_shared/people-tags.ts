import type { Tag } from "@bondery/schemas";
import { internal } from "../../lib/platform/errors/http-errors.js";
import { withSyncedWriteResult } from "../../lib/sync/synced-write.js";
import { assertOwnedPersonIds } from "./assert-owned-person-ids.js";
import { type DomainContext, DomainError } from "./context.js";
import { domainDb } from "./domain-db.js";
import { toTagDto } from "./prisma-helpers.js";
import { captureCurrentSyncTxid, withPersonTxid } from "./with-txid.js";

export async function upsertPeopleTagMembership(
  ctx: DomainContext,
  personId: string,
  tagId: string,
): Promise<{ tag: Tag; personId: string; txid: string; serverSequence: number }> {
  const { user } = ctx;

  const { serverSequence, value } = await withSyncedWriteResult(ctx, async (sw) => {
    const tagRow = await sw.db.tag.findFirst({ where: { id: tagId, userId: user.id } });
    if (!tagRow) {
      throw new DomainError("Tag not found", 404, "tag_not_found");
    }

    await assertOwnedPersonIds({ ...ctx, db: sw.db }, [personId]);

    // Not `upsert`: Prisma sends a SELECT and then an INSERT, so two first adds would collide.
    await sw.db.peopleTag.createMany({
      data: [{ personId, tagId, userId: user.id }],
      skipDuplicates: true,
    });

    const membership = await sw.db.peopleTag.findFirst({
      where: { personId, tagId, userId: user.id },
    });
    if (!membership) {
      throw internal("internal_server_error", "people_tag membership missing after upsert");
    }

    sw.touch("people_tags", [membership.id]);
    const { txid } = await withPersonTxid(sw.db, user.id, async () => ({ personId }));
    return { tag: toTagDto(tagRow), txid };
  });

  return { personId, serverSequence: serverSequence ?? 0, tag: value.tag, txid: value.txid };
}

export async function removePeopleTagMembership(
  ctx: DomainContext,
  personId: string,
  tagId: string,
): Promise<{ personId: string; tagId: string; txid: string; serverSequence: number }> {
  const { user } = ctx;

  const { serverSequence, value: txid } = await withSyncedWriteResult(ctx, async (sw) => {
    const membership = await sw.db.peopleTag.findFirst({
      select: { id: true },
      where: { personId, tagId, userId: user.id },
    });

    if (membership) {
      await sw.db.peopleTag.deleteMany({
        where: { personId, tagId, userId: user.id },
      });
      sw.remove("people_tags", [membership.id]);
    }

    const { txid: personTxid } = await withPersonTxid(sw.db, user.id, async () => ({ personId }));
    return personTxid;
  });

  return { personId, serverSequence: serverSequence ?? 0, tagId, txid };
}

export async function upsertPeopleTagMemberships(
  ctx: DomainContext,
  tagId: string,
  personIds: string[],
): Promise<{ addedCount: number; skippedCount: number; txid: string; serverSequence: number }> {
  const { user } = ctx;

  if (personIds.length === 0) {
    const tag = await domainDb(ctx).tag.findFirst({ where: { id: tagId, userId: user.id } });
    if (!tag) {
      throw new DomainError("Tag not found", 404, "tag_not_found");
    }
    return { addedCount: 0, serverSequence: 0, skippedCount: 0, txid: "" };
  }

  const { serverSequence, value } = await withSyncedWriteResult(ctx, async (sw) => {
    const tag = await sw.db.tag.findFirst({ where: { id: tagId, userId: user.id } });
    if (!tag) {
      throw new DomainError("Tag not found", 404, "tag_not_found");
    }

    await assertOwnedPersonIds({ ...ctx, db: sw.db }, personIds);

    const existingRows = await sw.db.peopleTag.findMany({
      select: { personId: true },
      where: {
        personId: { in: personIds },
        tagId,
        userId: user.id,
      },
    });

    const existingIds = new Set(existingRows.map((row) => row.personId));
    const newPersonIds = personIds.filter((id) => !existingIds.has(id));
    const skippedCount = personIds.length - newPersonIds.length;

    if (newPersonIds.length > 0) {
      await sw.db.peopleTag.createMany({
        data: newPersonIds.map((personId) => ({
          personId,
          tagId,
          userId: user.id,
        })),
        skipDuplicates: true,
      });
    }

    const created = await sw.db.peopleTag.findMany({
      select: { id: true },
      where: {
        personId: { in: newPersonIds },
        tagId,
        userId: user.id,
      },
    });
    sw.touch(
      "people_tags",
      created.map((row) => row.id),
    );

    const txid = await captureCurrentSyncTxid(sw.db);
    return { addedCount: newPersonIds.length, skippedCount, txid };
  });

  return {
    addedCount: value.addedCount,
    serverSequence: serverSequence ?? 0,
    skippedCount: value.skippedCount,
    txid: value.txid,
  };
}

export async function removePeopleTagMemberships(
  ctx: DomainContext,
  tagId: string,
  personIds: string[],
): Promise<{ removedCount: number; txid: string; serverSequence: number }> {
  const { user } = ctx;

  const { serverSequence, value } = await withSyncedWriteResult(ctx, async (sw) => {
    const memberships = await sw.db.peopleTag.findMany({
      select: { id: true },
      where: {
        personId: { in: personIds },
        tagId,
        userId: user.id,
      },
    });

    const deleted = await sw.db.peopleTag.deleteMany({
      where: {
        personId: { in: personIds },
        tagId,
        userId: user.id,
      },
    });

    sw.remove(
      "people_tags",
      memberships.map((row) => row.id),
    );

    const txid = await captureCurrentSyncTxid(sw.db);
    return { removedCount: deleted.count, txid };
  });

  return {
    removedCount: value.removedCount,
    serverSequence: serverSequence ?? 0,
    txid: value.txid,
  };
}
