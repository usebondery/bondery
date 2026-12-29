import { cleanPersonName } from "@bondery/helpers/name";
import type {
  ScrapedEducationEntry,
  ScrapedWorkHistoryEntry,
  UpdateContactInput,
} from "@bondery/schemas";
import { clampContactIdentity } from "../../lib/contacts/clamp-identity.js";
import { loadEnrichedContact } from "../../lib/contacts/enrichment.js";
import { findPersonIdBySocial } from "../../lib/contacts/socials.js";
import { resolveExtensionDefaultGroup, resolvePrimarySocial } from "../../lib/extension/helpers.js";
import { assignContactsToDefaultImportGroup } from "../../lib/import/default-groups.js";
import {
  updateContactPhoto,
  uploadAllLinkedInLogos,
  upsertLinkedInHistory,
} from "../../lib/import/linkedin-helpers.js";
import { internal } from "../../lib/platform/errors/http-errors.js";
import { checkContactUpdateConflict } from "../../lib/sync/conflict.js";
import { withSyncedWrite } from "../../lib/sync/synced-write.js";
import { type DomainContext, DomainError } from "../_shared/context.js";
import { domainDb } from "../_shared/domain-db.js";
import type { PreparedContactPatch } from "./apply-contact-patch.js";
import {
  prepareCreateContact,
  toCreateContactError,
  writeCreateContact,
} from "./create-contact.js";
import { prepareUpdateContact, writeUpdateContact } from "./update-contact.js";

/**
 * Drops each prepared field that the locked row already has. The coordinates and the timezone
 * come from the location, so they go with it.
 */
function stillEmptyFields(
  patch: PreparedContactPatch,
  row: { headline: string | null; location: string | null; notes: string | null },
): PreparedContactPatch {
  const { headline, location, notes, timezone, ...rest } = patch.updates;
  return {
    ...patch,
    coordinates: row.location ? undefined : patch.coordinates,
    updates: {
      ...rest,
      ...(headline === undefined || row.headline ? {} : { headline }),
      ...(notes === undefined || row.notes ? {} : { notes }),
      ...(location === undefined || row.location ? {} : { location, timezone }),
    },
  };
}

export type ExtensionUpsertInput = {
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
    patch.notes = input.notes;
  }
  return clampContactIdentity(patch);
}

export async function upsertContactFromExtension(ctx: DomainContext, input: ExtensionUpsertInput) {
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

  let existingContactId: string | null;
  try {
    existingContactId = await findPersonIdBySocial(
      db,
      user.id,
      primarySocial.platform,
      primarySocial.handle,
    );
  } catch (error) {
    throw internal("contact_failed_to_look_up_contact", error);
  }

  await uploadAllLinkedInLogos(user.id, workHistory, educationHistory);

  // Prepare outside the transaction: validation and geocoding.
  const earlierRow = existingContactId
    ? await db.people.findFirst({
        select: { headline: true, location: true, notes: true },
        where: { id: existingContactId, userId: user.id },
      })
    : null;
  if (existingContactId && !earlierRow) {
    throw internal("contact_failed_to_look_up_contact");
  }

  const cleanedMiddleName = cleanPersonName(middleName);
  const cleanedLastName = cleanPersonName(lastName);
  const preparedCreate = existingContactId
    ? null
    : await prepareCreateContact(ctx, {
        ...clampContactIdentity({
          firstName: cleanPersonName(firstName) || primarySocial.handle || "Unknown",
          ...(cleanedLastName ? { lastName: cleanedLastName } : {}),
          ...(cleanedMiddleName ? { middleName: cleanedMiddleName } : {}),
          ...(headline ? { headline } : {}),
        }),
        ...(location ? { location } : {}),
        ...(notes ? { notes } : {}),
        ...(primarySocial.platform === "linkedin" ? { linkedin: primarySocial.handle } : {}),
        ...(primarySocial.platform === "instagram" ? { instagram: primarySocial.handle } : {}),
        ...(primarySocial.platform === "facebook" ? { facebook: primarySocial.handle } : {}),
      });

  // Also prepared for a new contact: a parallel save can create it first.
  const fillPatch = extensionEmptyFieldPatch(
    earlierRow ?? { headline: null, location: null, notes: null },
    { headline, location, notes },
  );
  const preparedFill =
    Object.keys(fillPatch).length > 0
      ? await prepareUpdateContact(ctx, { patch: fillPatch, personId: existingContactId ?? "" })
      : null;

  const extensionGroup = resolveExtensionDefaultGroup(primarySocial.platform);

  // Names the step that failed, so the error after the rollback keeps its code.
  let step: "lookup" | "contact" | "group" | "history" = "lookup";

  const saved = await withSyncedWrite(ctx, async (sw) => {
    // No unique index on handles yet, so this lock makes parallel saves of one handle take turns.
    const lockName = `extension_save:${sw.userId}:${primarySocial.platform}:${primarySocial.handle}`;
    await sw.db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockName}, 0))`;
    const lockedId = await findPersonIdBySocial(
      sw.db,
      sw.userId,
      primarySocial.platform,
      primarySocial.handle,
    );

    let personId: string;
    let needsPhoto = true;
    step = "contact";
    if (lockedId) {
      await checkContactUpdateConflict(sw.db, sw.userId, lockedId, undefined);
      const row = await sw.db.people.findFirstOrThrow({
        select: { hasAvatar: true, headline: true, location: true, notes: true },
        where: { id: lockedId, userId: sw.userId },
      });
      const patch = preparedFill ? stillEmptyFields(preparedFill.patch, row) : null;
      if (preparedFill && patch && Object.keys(patch.updates).length > 0) {
        await writeUpdateContact(sw, { ...preparedFill, patch, personId: lockedId });
      }
      personId = lockedId;
      needsPhoto = !row.hasAvatar;
    } else {
      if (!preparedCreate) {
        // The contact was deleted after the first lookup. The next save creates it again.
        throw internal("contact_failed_to_look_up_contact");
      }
      ({ personId } = await writeCreateContact(sw, preparedCreate));
      if (extensionGroup) {
        step = "group";
        await assignContactsToDefaultImportGroup(sw, extensionGroup, [personId]);
      }
    }

    step = "history";
    await upsertLinkedInHistory(sw.db, {
      educationHistory,
      linkedinBio,
      personId,
      userId: sw.userId,
      workHistory,
    });
    step = "contact";

    return { existed: Boolean(lockedId), needsPhoto, personId };
  }).catch((error: unknown) => {
    if (step === "lookup") {
      throw error instanceof DomainError
        ? error
        : internal("contact_failed_to_look_up_contact", error);
    }
    if (step === "group") {
      throw internal("contact_failed_to_assign_default_group", error);
    }
    if (step === "history") {
      throw error;
    }
    throw toCreateContactError(error, undefined);
  });

  // After the commit: a photo that fails must not undo the saved contact.
  if (profileImageUrl && saved.needsPhoto) {
    await updateContactPhoto(ctx, saved.personId, profileImageUrl);
  }

  const contact = await loadEnrichedContact(db, user.id, saved.personId, undefined, log);
  if (!contact) {
    throw internal(
      saved.existed
        ? "contact_contact_was_updated_but_could_not_be_loa"
        : "contact_contact_was_created_but_could_not_be_loa",
    );
  }

  return { contact, existed: saved.existed };
}
