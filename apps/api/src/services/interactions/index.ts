import type { Prisma } from "@bondery/db";
import { detachPromise } from "@bondery/helpers/async";
import type {
  AvatarTransformOptions,
  CreateInteractionInput,
  InteractionType,
  UpdateInteractionInput,
} from "@bondery/schemas";
import { assertOwnedPersonIds } from "../../domains/_shared/assert-owned-person-ids.js";
import { type DomainContext, DomainError } from "../../domains/_shared/context.js";
import { domainDb } from "../../domains/_shared/domain-db.js";
import { blankToNull } from "../../lib/platform/blank-text.js";
import { internal } from "../../lib/platform/errors/http-errors.js";
import { withSyncedWrite } from "../../lib/sync/synced-write.js";
import { maybeCaptureActivation } from "../analytics/maybe-capture-activation.js";
import { loadFormattedInteraction } from "./format.js";
import { refreshLastInteraction } from "./refresh-last-interaction.js";

type FormattedInteraction = NonNullable<Awaited<ReturnType<typeof loadFormattedInteraction>>>;

async function requireOwnedInteraction(ctx: DomainContext, interactionId: string) {
  const db = domainDb(ctx);
  const interaction = await db.interaction.findFirst({
    select: { date: true, id: true, title: true, type: true },
    where: { id: interactionId, userId: ctx.user.id },
  });

  if (!interaction) {
    throw new DomainError("Interaction not found", 404, "interaction_not_found");
  }

  return interaction;
}

function uniqueIds(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

async function refreshAndTouch(
  ctx: DomainContext,
  sw: { db: DomainContext["db"]; touch: (table: "people", ids: Iterable<string>) => void },
  personIds: readonly string[],
  linkedGonePersonIds?: readonly string[],
): Promise<void> {
  const changedIds = await refreshLastInteraction(
    { ...ctx, db: sw.db },
    personIds,
    linkedGonePersonIds === undefined ? {} : { linkedGonePersonIds },
  );
  sw.touch("people", changedIds);
}

export { loadFormattedInteraction, mapInteractionParticipant } from "./format.js";
export { refreshLastInteraction } from "./refresh-last-interaction.js";
export type { FormattedInteraction };

export async function createInteraction(
  ctx: DomainContext,
  input: CreateInteractionInput,
): Promise<FormattedInteraction> {
  const { user } = ctx;

  await assertOwnedPersonIds(ctx, input.participantIds);

  const interactionId = await withSyncedWrite(ctx, async (sw) => {
    const interaction = await sw.db.interaction.create({
      data: {
        date: new Date(input.date),
        description: blankToNull(input.description),
        title: blankToNull(input.title),
        type: input.type,
        userId: user.id,
      },
      select: { id: true },
    });

    if (input.participantIds.length > 0) {
      await sw.db.interactionParticipant.createMany({
        data: input.participantIds.map((personId) => ({
          interactionId: interaction.id,
          personId,
        })),
      });

      await refreshAndTouch(ctx, sw, input.participantIds);
    }

    return interaction.id;
  });

  const formatted = await loadFormattedInteraction(ctx, interactionId);
  if (!formatted) {
    throw internal("interaction_interaction_was_created_but_could_not_be");
  }

  detachPromise(maybeCaptureActivation(ctx, "first_interaction"));

  return formatted;
}

export async function updateInteraction(
  ctx: DomainContext,
  interactionId: string,
  input: UpdateInteractionInput,
  avatarOptions?: AvatarTransformOptions,
): Promise<FormattedInteraction> {
  const { user } = ctx;

  await requireOwnedInteraction(ctx, interactionId);

  if (input.participantIds) {
    await assertOwnedPersonIds(ctx, input.participantIds);
  }

  await withSyncedWrite(ctx, async (sw) => {
    const updates: Prisma.InteractionUpdateManyMutationInput = {};
    if (input.title !== undefined) {
      updates.title = input.title;
    }
    if (input.description !== undefined) {
      updates.description = input.description;
    }
    if (input.type !== undefined) {
      updates.type = input.type;
    }
    if (input.date !== undefined) {
      updates.date = new Date(input.date);
    }

    if (Object.keys(updates).length > 0) {
      const updated = await sw.db.interaction.updateMany({
        data: updates,
        where: { id: interactionId, userId: user.id },
      });
      if (updated.count === 0) {
        throw new DomainError("Interaction not found", 404, "interaction_not_found");
      }
    }

    const previousParticipants = await sw.db.interactionParticipant.findMany({
      select: { personId: true },
      where: { interactionId },
    });
    const previousIds = previousParticipants.map((participant) => participant.personId);

    if (input.participantIds) {
      await sw.db.interactionParticipant.deleteMany({
        where: { interactionId },
      });

      if (input.participantIds.length > 0) {
        await sw.db.interactionParticipant.createMany({
          data: input.participantIds.map((personId) => ({
            interactionId,
            personId,
          })),
        });
      }

      await refreshAndTouch(ctx, sw, uniqueIds([...previousIds, ...input.participantIds]));
    } else if (input.date !== undefined) {
      await refreshAndTouch(ctx, sw, previousIds);
    }
  });

  const formatted = await loadFormattedInteraction(ctx, interactionId, avatarOptions);
  if (!formatted) {
    throw new DomainError("Interaction not found", 404, "interaction_not_found");
  }

  return formatted;
}

export async function deleteInteraction(ctx: DomainContext, interactionId: string) {
  await requireOwnedInteraction(ctx, interactionId);

  await withSyncedWrite(ctx, async (sw) => {
    const participants = await sw.db.interactionParticipant.findMany({
      select: { personId: true },
      where: { interactionId },
    });
    // Read pointers before DELETE. The FK is ON DELETE SET NULL, so a stale date
    // would look manual after the interaction row is gone.
    const pointers = await sw.db.people.findMany({
      select: { id: true },
      where: { lastInteractionActivityId: interactionId, userId: ctx.user.id },
    });
    const pointerIds = pointers.map((person) => person.id);
    const affectedIds = uniqueIds([
      ...participants.map((participant) => participant.personId),
      ...pointerIds,
    ]);

    await sw.db.interactionParticipant.deleteMany({
      where: { interactionId },
    });

    const deleted = await sw.db.interaction.deleteMany({
      where: { id: interactionId, userId: ctx.user.id },
    });
    if (deleted.count === 0) {
      throw new DomainError("Interaction not found", 404, "interaction_not_found");
    }

    await refreshAndTouch(ctx, sw, affectedIds, pointerIds);
  });
}

export async function logInteraction(
  ctx: DomainContext,
  input: {
    title?: string;
    type: InteractionType;
    description?: string;
    date: string;
    participantIds: string[];
  },
) {
  const db = domainDb(ctx);

  const interaction = await createInteraction(ctx, {
    date: input.date,
    description: input.description,
    participantIds: input.participantIds,
    title: input.title,
    type: input.type,
  });

  const participants = await db.people.findMany({
    select: { firstName: true, lastName: true },
    where: { id: { in: input.participantIds }, userId: ctx.user.id },
  });

  const names =
    participants.map((p) => [p.firstName, p.lastName].filter(Boolean).join(" ")).join(", ") ||
    "unknown";

  return {
    date: input.date,
    id: interaction.id,
    message: `Logged ${input.type} interaction on ${input.date} with ${names}`,
    participants: names,
    type: input.type,
  };
}

export async function addParticipantsToInteraction(
  ctx: DomainContext,
  interactionId: string,
  participantIds: string[],
) {
  await requireOwnedInteraction(ctx, interactionId);

  await assertOwnedPersonIds(ctx, participantIds);

  const newIds = await withSyncedWrite(ctx, async (sw) => {
    const existing = await sw.db.interactionParticipant.findMany({
      select: { personId: true },
      where: { interactionId },
    });

    const existingIds = new Set(existing.map((p) => p.personId));
    const addedIds = participantIds.filter((id) => !existingIds.has(id));

    if (addedIds.length === 0) {
      return addedIds;
    }

    await sw.db.interactionParticipant.createMany({
      data: addedIds.map((personId) => ({
        interactionId,
        personId,
      })),
    });

    await refreshAndTouch(ctx, sw, addedIds);
    return addedIds;
  });

  if (newIds.length === 0) {
    return {
      message: "All specified contacts are already part of this interaction.",
    };
  }

  const db = domainDb(ctx);
  const participants = await db.people.findMany({
    select: { firstName: true, lastName: true },
    where: { id: { in: newIds }, userId: ctx.user.id },
  });

  const names =
    participants.map((p) => [p.firstName, p.lastName].filter(Boolean).join(" ")).join(", ") ||
    "unknown";

  return {
    interactionId,
    message: `Added ${names} to the interaction.`,
    participantsAdded: names,
  };
}

export async function removeParticipantsFromInteraction(
  ctx: DomainContext,
  interactionId: string,
  participantIds: string[],
) {
  await requireOwnedInteraction(ctx, interactionId);
  await assertOwnedPersonIds(ctx, participantIds);

  await withSyncedWrite(ctx, async (sw) => {
    const pointers = await sw.db.people.findMany({
      select: { id: true },
      where: {
        id: { in: participantIds },
        lastInteractionActivityId: interactionId,
        userId: ctx.user.id,
      },
    });

    await sw.db.interactionParticipant.deleteMany({
      where: {
        interactionId,
        personId: { in: participantIds },
      },
    });

    // A removed participant whose pointer is this interaction still holds the
    // activity id. Refresh them so the stale date is not treated as manual.
    await refreshAndTouch(
      ctx,
      sw,
      participantIds,
      pointers.map((person) => person.id),
    );
  });

  const db = domainDb(ctx);
  const people = await db.people.findMany({
    select: { firstName: true, lastName: true },
    where: { id: { in: participantIds }, userId: ctx.user.id },
  });

  const names =
    people.map((p) => [p.firstName, p.lastName].filter(Boolean).join(" ")).join(", ") || "unknown";

  return {
    interactionId,
    message: `Removed ${names} from the interaction.`,
    participantsRemoved: names,
  };
}

export async function updateInteractionDetails(
  ctx: DomainContext,
  interactionId: string,
  input: {
    title?: string;
    type?: InteractionType;
    date?: string;
    description?: string;
  },
) {
  const updates: Prisma.InteractionUpdateManyMutationInput = {};
  if (input.title !== undefined) {
    updates.title = input.title;
  }
  if (input.type !== undefined) {
    updates.type = input.type;
  }
  if (input.date !== undefined) {
    updates.date = new Date(input.date);
  }
  if (input.description !== undefined) {
    updates.description = input.description;
  }

  if (Object.keys(updates).length === 0) {
    throw new DomainError("No fields to update were provided.", 400, "interaction_no_fields");
  }

  await requireOwnedInteraction(ctx, interactionId);

  const interaction = await withSyncedWrite(ctx, async (sw) => {
    const updated = await sw.db.interaction.updateMany({
      data: updates,
      where: { id: interactionId, userId: ctx.user.id },
    });
    if (updated.count === 0) {
      throw new DomainError("Interaction not found", 404, "interaction_not_found");
    }

    const row = await sw.db.interaction.findFirst({
      select: {
        date: true,
        description: true,
        id: true,
        title: true,
        type: true,
      },
      where: { id: interactionId, userId: ctx.user.id },
    });
    if (!row) {
      throw new DomainError("Interaction not found", 404, "interaction_not_found");
    }

    if (input.date !== undefined) {
      const participants = await sw.db.interactionParticipant.findMany({
        select: { personId: true },
        where: { interactionId },
      });
      await refreshAndTouch(
        ctx,
        sw,
        participants.map((participant) => participant.personId),
      );
    }

    return row;
  });

  return {
    date: interaction.date.toISOString(),
    description: interaction.description,
    id: interaction.id,
    message: "Updated interaction successfully.",
    title: interaction.title,
    type: interaction.type,
  };
}

export async function deleteInteractionWithSummary(ctx: DomainContext, interactionId: string) {
  const interaction = await requireOwnedInteraction(ctx, interactionId);

  await deleteInteraction(ctx, interactionId);

  return {
    message: `Deleted ${interaction.type} interaction "${interaction.title ?? "(untitled)"}" from ${interaction.date.toISOString()}.`,
  };
}
