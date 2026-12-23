/**
 * Recompute `people.last_interaction` from logged interactions (ADR 0045).
 *
 * The candidate is the newest interaction of the person. A date more than one day
 * in the future counts only when the person has no earlier interaction and no
 * manual date. A date the user set by hand (no linked interaction) stays when it
 * is newer than the candidate, and when the candidate is more than one day ahead.
 * When the linked interaction is gone, the candidate replaces the date.
 */
import type { DomainContext } from "../../domains/_shared/context.js";
import { domainDb } from "../../domains/_shared/domain-db.js";

const FUTURE_INTERACTION_GRACE_MS = 24 * 60 * 60 * 1000;

type InteractionCandidate = {
  date: Date;
  id: string;
};

type RefreshLastInteractionOptions = {
  /**
   * People whose `last_interaction_activity_id` pointed at an interaction that
   * this write deleted. After `ON DELETE SET NULL` the date looks manual, so
   * these ids skip the manual-date keep rule.
   */
  linkedGonePersonIds?: readonly string[];
};

function uniqueIds(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

function pickCandidate(
  interactions: InteractionCandidate[],
  nowMs: number,
): InteractionCandidate | null {
  if (interactions.length === 0) {
    return null;
  }

  const horizon = nowMs + FUTURE_INTERACTION_GRACE_MS;
  const notFarFuture = interactions.filter((interaction) => interaction.date.getTime() <= horizon);
  const pool = notFarFuture.length > 0 ? notFarFuture : interactions;

  return pool.reduce((best, current) => {
    if (current.date.getTime() > best.date.getTime()) {
      return current;
    }
    if (current.date.getTime() === best.date.getTime() && current.id > best.id) {
      return current;
    }
    return best;
  });
}

function sameInstant(left: Date | null, right: Date | null): boolean {
  if (left === null || right === null) {
    return left === right;
  }
  return left.getTime() === right.getTime();
}

/**
 * Refresh the derived last-interaction date for every given person.
 * Uses one people read and one participant read, then batched updates.
 * Returns the ids whose stored date or activity link changed.
 */
export async function refreshLastInteraction(
  ctx: DomainContext,
  personIds: readonly string[],
  options: RefreshLastInteractionOptions = {},
): Promise<string[]> {
  const uniquePersonIds = uniqueIds(personIds);
  if (uniquePersonIds.length === 0) {
    return [];
  }

  const db = domainDb(ctx);
  const userId = ctx.user.id;
  const linkedGone = new Set(options.linkedGonePersonIds ?? []);

  const [people, memberships] = await Promise.all([
    db.people.findMany({
      select: {
        id: true,
        lastInteraction: true,
        lastInteractionActivityId: true,
      },
      where: { id: { in: uniquePersonIds }, userId },
    }),
    db.interactionParticipant.findMany({
      select: {
        interaction: { select: { date: true, id: true } },
        personId: true,
      },
      where: {
        interaction: { userId },
        personId: { in: uniquePersonIds },
      },
    }),
  ]);

  const interactionsByPerson = new Map<string, InteractionCandidate[]>();
  for (const membership of memberships) {
    const list = interactionsByPerson.get(membership.personId) ?? [];
    list.push({ date: membership.interaction.date, id: membership.interaction.id });
    interactionsByPerson.set(membership.personId, list);
  }

  const nowMs = Date.now();
  const changedIds: string[] = [];
  const groups = new Map<
    string,
    { ids: string[]; lastInteraction: Date | null; lastInteractionActivityId: string | null }
  >();

  for (const person of people) {
    const interactions = interactionsByPerson.get(person.id) ?? [];
    const candidate = pickCandidate(interactions, nowMs);
    const interactionIds = new Set(interactions.map((interaction) => interaction.id));
    const linkedInteractionGone =
      linkedGone.has(person.id) ||
      (person.lastInteractionActivityId !== null &&
        !interactionIds.has(person.lastInteractionActivityId));
    const manualDate =
      person.lastInteractionActivityId === null &&
      person.lastInteraction !== null &&
      !linkedInteractionGone
        ? person.lastInteraction
        : null;

    let nextDate: Date | null;
    let nextActivityId: string | null;
    const candidateIsFarFuture =
      candidate !== null && candidate.date.getTime() > nowMs + FUTURE_INTERACTION_GRACE_MS;
    if (
      manualDate !== null &&
      (candidate === null ||
        candidateIsFarFuture ||
        manualDate.getTime() > candidate.date.getTime())
    ) {
      nextDate = manualDate;
      nextActivityId = null;
    } else if (candidate === null) {
      nextDate = null;
      nextActivityId = null;
    } else {
      nextDate = candidate.date;
      nextActivityId = candidate.id;
    }

    if (
      sameInstant(person.lastInteraction, nextDate) &&
      person.lastInteractionActivityId === nextActivityId
    ) {
      continue;
    }

    const key = `${nextDate?.toISOString() ?? ""}|${nextActivityId ?? ""}`;
    const group = groups.get(key) ?? {
      ids: [],
      lastInteraction: nextDate,
      lastInteractionActivityId: nextActivityId,
    };
    group.ids.push(person.id);
    groups.set(key, group);
    changedIds.push(person.id);
  }

  for (const group of groups.values()) {
    // biome-ignore lint/plugin: Called from interaction writes in index.ts, which record the people sync change.
    await db.people.updateMany({
      data: {
        lastInteraction: group.lastInteraction,
        lastInteractionActivityId: group.lastInteractionActivityId,
      },
      where: { id: { in: group.ids }, userId },
    });
  }

  return changedIds;
}
