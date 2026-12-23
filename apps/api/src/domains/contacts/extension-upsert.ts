import type { Prisma } from "@bondery/db";
import { detachPromise } from "@bondery/helpers/async";
import { cleanPersonName } from "@bondery/helpers/name";
import type {
  ScrapedEducationEntry,
  ScrapedWorkHistoryEntry,
  SocialPlatform,
  UpdateContactInput,
} from "@bondery/schemas";
import { loadEnrichedContact } from "../../lib/contacts/enrichment.js";
import { lockSocialHandle } from "../../lib/contacts/social-handle-lock.js";
import { findPersonIdBySocial, upsertContactSocials } from "../../lib/contacts/socials.js";
import { resolveExtensionDefaultGroup, resolvePrimarySocial } from "../../lib/extension/helpers.js";
import { assignContactsToDefaultImportGroup } from "../../lib/import/default-groups.js";
import {
  updateContactPhoto,
  uploadAllLinkedInLogos,
  upsertLinkedInHistory,
} from "../../lib/import/linkedin-helpers.js";
import { sanitizeNotesHtml } from "../../lib/notes/sanitize-notes-html.js";
import { internal } from "../../lib/platform/errors/http-errors.js";
import { buildContactSnapshotChanges } from "../../lib/sync/build-changes.js";
import { emitSyncBatch } from "../../lib/sync/emit-change.js";
import { maybeCaptureActivation } from "../../services/analytics/maybe-capture-activation.js";
import { type DomainContext, DomainError, syncEmitMetaFromContext } from "../_shared/context.js";
import { domainDb } from "../_shared/domain-db.js";
import { updateContact } from "./update-contact.js";

type ExtensionUpsertFields = {
  instagram?: string;
  linkedin?: string;
  facebook?: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  profileImageUrl?: string;
  headline?: string;
  location?: string;
  notes?: string;
  workHistory?: ScrapedWorkHistoryEntry[];
  educationHistory?: ScrapedEducationEntry[];
  linkedinBio?: string;
};

async function findOrCreateExtensionContact(
  tx: Prisma.TransactionClient,
  input: {
    firstName?: string;
    lastName?: string;
    middleName?: string;
    primarySocial: { handle: string; platform: SocialPlatform };
    userId: string;
  },
): Promise<{ createdId: string | null; existingId: string | null }> {
  await lockSocialHandle(
    tx,
    input.userId,
    input.primarySocial.platform,
    input.primarySocial.handle,
  );
  const foundId = await findPersonIdBySocial(
    tx,
    input.userId,
    input.primarySocial.platform,
    input.primarySocial.handle,
  );
  if (foundId) {
    return { createdId: null, existingId: foundId };
  }

  const cleanedMiddleName = cleanPersonName(input.middleName);
  const cleanedLastName = cleanPersonName(input.lastName);
  const created = await tx.people.create({
    data: {
      firstName: cleanPersonName(input.firstName) || input.primarySocial.handle || "Unknown",
      lastInteraction: new Date(),
      myself: false,
      userId: input.userId,
      ...(cleanedLastName ? { lastName: cleanedLastName } : {}),
      ...(cleanedMiddleName ? { middleName: cleanedMiddleName } : {}),
    },
    select: { id: true },
  });
  await upsertContactSocials(
    tx,
    input.userId,
    created.id,
    input.primarySocial.platform,
    input.primarySocial.handle,
  );
  return { createdId: created.id, existingId: null };
}

/** Fill headline/location/notes only when the stored field is empty. */
export function extensionEmptyFieldPatch(
  existing: { headline: string | null; location: string | null; notes: string | null },
  input: { headline?: string; location?: string; notes?: string },
): UpdateContactInput {
  const patch: UpdateContactInput = {};
  if (input.headline && !existing.headline) {
    patch.headline = input.headline;
  }
  if (input.location && !existing.location) {
    patch.location = input.location;
  }
  if (input.notes && !existing.notes) {
    patch.notes = sanitizeNotesHtml(input.notes);
  }
  return patch;
}

export async function upsertContactFromExtension(ctx: DomainContext, input: ExtensionUpsertFields) {
  const { user, log } = ctx;
  const db = domainDb(ctx);
  const {
    instagram,
    linkedin,
    facebook,
    firstName,
    middleName,
    lastName,
    profileImageUrl,
    headline,
    location,
    notes,
    workHistory,
    educationHistory,
    linkedinBio,
  } = input;

  log?.info(
    {
      handle: linkedin ?? instagram ?? facebook,
      workHistoryCount: workHistory?.length ?? 0,
    },
    "[extension] POST received",
  );

  if (!instagram && !linkedin && !facebook) {
    throw new DomainError(
      "Instagram, LinkedIn, or Facebook username is required",
      400,
      "extension_username_required",
    );
  }

  const primarySocial = resolvePrimarySocial({ facebook, instagram, linkedin });
  if (!primarySocial) {
    throw new DomainError(
      "Instagram, LinkedIn, or Facebook username is required",
      400,
      "extension_username_required",
    );
  }

  await uploadAllLinkedInLogos(user.id, workHistory, educationHistory);

  let existingContactId: string | null;
  let createdContactId: string | null;
  try {
    const locked = await db.$transaction((tx) =>
      findOrCreateExtensionContact(tx, {
        firstName,
        lastName,
        middleName,
        primarySocial,
        userId: user.id,
      }),
    );
    existingContactId = locked.existingId;
    createdContactId = locked.createdId;
  } catch (error) {
    throw internal("contact_failed_to_look_up_contact", error);
  }

  if (existingContactId) {
    const existingContact = await db.people.findFirst({
      select: {
        hasAvatar: true,
        headline: true,
        id: true,
        location: true,
        notes: true,
      },
      where: { id: existingContactId, userId: user.id },
    });

    if (!existingContact) {
      throw internal("contact_failed_to_look_up_contact");
    }

    const patch = extensionEmptyFieldPatch(existingContact, { headline, location, notes });
    if (Object.keys(patch).length > 0) {
      await updateContact(ctx, { patch, personId: existingContact.id });
    }

    if (profileImageUrl && !existingContact.hasAvatar) {
      await updateContactPhoto(existingContact.id, user.id, profileImageUrl);
    }

    await upsertLinkedInHistory(
      db,
      user.id,
      existingContact.id,
      linkedinBio,
      workHistory,
      educationHistory,
    );

    const contact = await loadEnrichedContact(db, user.id, existingContact.id, undefined, log);
    if (!contact) {
      throw internal("contact_contact_was_updated_but_could_not_be_loa");
    }

    return { contact, existed: true };
  }

  if (!createdContactId) {
    throw internal("contact_failed_to_look_up_contact");
  }
  const newContactId = createdContactId;

  const createdChanges = await buildContactSnapshotChanges(user.id, newContactId, db);
  await emitSyncBatch(user.id, createdChanges, syncEmitMetaFromContext(ctx), db);
  detachPromise(maybeCaptureActivation(ctx, "first_contact"));

  const createdPatch = extensionEmptyFieldPatch(
    { headline: null, location: null, notes: null },
    { headline, location, notes },
  );
  if (Object.keys(createdPatch).length > 0) {
    await updateContact(ctx, { patch: createdPatch, personId: newContactId });
  }

  const extensionGroup = resolveExtensionDefaultGroup(primarySocial.platform);
  if (extensionGroup) {
    try {
      await assignContactsToDefaultImportGroup(ctx, extensionGroup, [newContactId]);
    } catch (error) {
      throw internal("contact_failed_to_assign_default_group", error);
    }
  }

  if (profileImageUrl) {
    await updateContactPhoto(newContactId, user.id, profileImageUrl);
  }

  if (workHistory && workHistory.length > 0) {
    log?.info(
      { count: workHistory.length, personId: newContactId },
      "[extension] Inserting work history for new contact",
    );
  }

  await upsertLinkedInHistory(
    db,
    user.id,
    newContactId,
    linkedinBio,
    workHistory,
    educationHistory,
  );

  const contact = await loadEnrichedContact(db, user.id, newContactId, undefined, log);
  if (!contact) {
    throw internal("contact_contact_was_created_but_could_not_be_loa");
  }

  return { contact, existed: false };
}

export type ExtensionUpsertInput = ExtensionUpsertFields;
