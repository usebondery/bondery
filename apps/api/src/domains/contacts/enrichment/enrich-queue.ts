import {
  getLinkedinEnrichEligibleCountWithDb,
  getLinkedinEnrichEligibleWithDb,
} from "../../../lib/data/contact-rpc.js";
import { internal } from "../../../lib/platform/errors/http-errors.js";
import { runInTransaction } from "../../../lib/sync/run-in-transaction.js";
import { type DomainContext, DomainError } from "../../_shared/context.js";
import { domainDb } from "../../_shared/domain-db.js";

export async function getEnrichQueueEligibleCount(
  ctx: DomainContext,
): Promise<{ eligibleCount: number }> {
  const { user } = ctx;
  const db = domainDb(ctx);

  try {
    const eligibleCount = await getLinkedinEnrichEligibleCountWithDb(db, user.id);
    return { eligibleCount };
  } catch (error) {
    throw internal(
      "contact_enrich_failed",
      error instanceof Error ? error.message : "contact_enrich_failed",
    );
  }
}

export async function initEnrichQueue(
  ctx: DomainContext,
  personId?: string,
): Promise<{ totalEligible: number }> {
  const { user } = ctx;
  const db = domainDb(ctx);

  if (personId) {
    const person = await db.people.findFirst({
      select: { id: true },
      where: { id: personId, userId: user.id },
    });

    if (!person) {
      throw new DomainError("Contact not found", 404, "contact_not_found");
    }

    try {
      await runInTransaction(db, async (tx) => {
        await tx.linkedinEnrichQueue.deleteMany({
          where: { userId: user.id },
        });
        await tx.linkedinEnrichQueue.create({
          data: {
            personId,
            status: "pending",
            userId: user.id,
          },
        });
      });
    } catch (error) {
      throw internal(
        "contact_enrich_failed",
        error instanceof Error ? error.message : "contact_enrich_failed",
      );
    }

    return { totalEligible: 1 };
  }

  let eligible: Awaited<ReturnType<typeof getLinkedinEnrichEligibleWithDb>>;
  try {
    eligible = await getLinkedinEnrichEligibleWithDb(db, user.id, 25);
  } catch (error) {
    throw internal(
      "contact_enrich_failed",
      error instanceof Error ? error.message : "contact_enrich_failed",
    );
  }

  const totalEligible = eligible.length;

  try {
    await runInTransaction(db, async (tx) => {
      await tx.linkedinEnrichQueue.deleteMany({
        where: { userId: user.id },
      });
      if (totalEligible === 0) {
        return;
      }
      await tx.linkedinEnrichQueue.createMany({
        data: eligible.map((row) => ({
          personId: row.person_id,
          status: "pending",
          userId: user.id,
        })),
      });
    });
  } catch (error) {
    throw internal(
      "contact_enrich_failed",
      error instanceof Error ? error.message : "contact_enrich_failed",
    );
  }

  return { totalEligible };
}

export async function updateEnrichQueueItem(
  ctx: DomainContext,
  queueItemId: string,
  status: "completed" | "failed",
  errorMessage?: string | null,
): Promise<{ success: true }> {
  const { user } = ctx;
  const db = domainDb(ctx);

  const updated = await db.linkedinEnrichQueue.updateMany({
    data: {
      errorMessage: errorMessage ?? null,
      status,
    },
    where: { id: queueItemId, userId: user.id },
  });

  if (updated.count === 0) {
    throw internal("contact_enrich_failed", "Queue item not found");
  }

  return { success: true };
}

export async function cancelEnrichQueue(ctx: DomainContext): Promise<{ success: true }> {
  const { user } = ctx;
  const db = domainDb(ctx);

  try {
    await db.linkedinEnrichQueue.deleteMany({
      where: { userId: user.id },
    });
  } catch (error) {
    throw internal(
      "contact_enrich_failed",
      error instanceof Error ? error.message : "contact_enrich_failed",
    );
  }

  return { success: true };
}

export async function getEnrichQueueStatusCounts(
  ctx: DomainContext,
): Promise<{ completed: number; failed: number; pending: number }> {
  const { user } = ctx;
  const db = domainDb(ctx);

  try {
    const grouped = await db.linkedinEnrichQueue.groupBy({
      _count: { status: true },
      by: ["status"],
      where: { userId: user.id },
    });

    const counts = { completed: 0, failed: 0, pending: 0 };
    for (const group of grouped) {
      if (group.status === "pending" || group.status === "processing") {
        counts.pending += group._count.status;
      } else if (group.status === "completed") {
        counts.completed += group._count.status;
      } else if (group.status === "failed") {
        counts.failed += group._count.status;
      }
    }

    return counts;
  } catch (error) {
    throw internal(
      "contact_enrich_failed",
      error instanceof Error ? error.message : "contact_enrich_failed",
    );
  }
}

export async function getEnrichQueueNextBatch(ctx: DomainContext): Promise<{
  items: Array<{
    firstName: string | null;
    lastName: string | null;
    linkedinHandle: string | null;
    personId: string;
    queueItemId: string;
  }>;
}> {
  const BATCH_LIMIT = 50;
  const { user } = ctx;
  const db = domainDb(ctx);

  const queueItems = await db.linkedinEnrichQueue.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, personId: true },
    take: BATCH_LIMIT,
    where: { status: "pending", userId: user.id },
  });

  if (queueItems.length === 0) {
    return { items: [] };
  }

  const personIds = queueItems.map((item) => item.personId);

  const [socials, people] = await Promise.all([
    db.peopleSocial.findMany({
      select: { handle: true, personId: true },
      where: {
        personId: { in: personIds },
        platform: "linkedin",
        userId: user.id,
      },
    }),
    db.people.findMany({
      select: { firstName: true, id: true, lastName: true },
      where: { id: { in: personIds }, userId: user.id },
    }),
  ]);

  const handleMap = new Map(socials.map((row) => [row.personId, row.handle]));
  const nameMap = new Map(
    people.map((person) => [
      person.id,
      { firstName: person.firstName ?? null, lastName: person.lastName ?? null },
    ]),
  );

  return {
    items: queueItems.map((item) => ({
      firstName: nameMap.get(item.personId)?.firstName ?? null,
      lastName: nameMap.get(item.personId)?.lastName ?? null,
      linkedinHandle: handleMap.get(item.personId) ?? null,
      personId: item.personId,
      queueItemId: item.id,
    })),
  };
}
