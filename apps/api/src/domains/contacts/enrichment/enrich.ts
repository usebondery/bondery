import type { Prisma } from "@bondery/db";
import { cleanPersonName } from "@bondery/helpers/name";
import type { EnrichContactRequest } from "@bondery/schemas";
import type { BridgeRunIngestContext } from "../../../lib/bridge/run-context.js";
import { clampIdentityField } from "../../../lib/contacts/clamp-identity.js";
import {
  updateContactPhoto,
  uploadAllLinkedInLogos,
  upsertLinkedInHistory,
} from "../../../lib/import/linkedin-helpers.js";
import { getGeocoder } from "../../../lib/integrations/mapy.js";
import { isMapsConfigured } from "../../../lib/integrations/mapy-client.js";
import { withSyncedWrite } from "../../../lib/sync/synced-write.js";
import { type DomainContext, DomainError } from "../../_shared/context.js";
import { domainDb } from "../../_shared/domain-db.js";
import { isBlank, onlyEmptyFields } from "./fill-empty-fields.js";

/**
 * Write one LinkedIn profile onto a contact.
 * Without `run` the user asked for it, so LinkedIn values replace names, location and photo.
 * With `run` it is a background Bridge write, which fills only the fields that are empty.
 */
export async function enrichContact(
  ctx: DomainContext,
  personId: string,
  input: EnrichContactRequest,
  run?: BridgeRunIngestContext,
): Promise<{ success: true }> {
  const { user, log } = ctx;
  const db = domainDb(ctx);
  const {
    firstName,
    middleName,
    lastName,
    profileImageUrl,
    headline,
    location,
    linkedinBio,
    workHistory,
    educationHistory,
  } = input;

  log?.info(
    {
      educationCount: educationHistory?.length ?? 0,
      hasBio: Boolean(linkedinBio),
      personId,
      userId: user.id,
      workHistoryCount: workHistory?.length ?? 0,
    },
    "[enrich] POST received",
  );

  const person = await db.people.findFirst({
    select: { hasAvatar: true, headline: true, id: true, location: true },
    where: { id: personId, userId: user.id },
  });

  if (!person) {
    throw new DomainError("Contact not found", 404, "contact_not_found");
  }

  const hasWork = Boolean(workHistory && workHistory.length > 0);
  const hasEducation = Boolean(educationHistory && educationHistory.length > 0);
  if (!hasWork && !hasEducation && !linkedinBio) {
    log?.warn({ personId }, "[enrich] No LinkedIn history in payload");
  }

  await upsertLinkedInHistory(db, {
    educationHistory,
    linkedinBio,
    personId,
    userId: user.id,
    workHistory,
  });

  try {
    await uploadAllLinkedInLogos(user.id, workHistory, educationHistory);
  } catch (error) {
    log?.error({ err: error }, "[enrich] Logo upload failed, continuing");
  }

  if (profileImageUrl && !(run && person.hasAvatar)) {
    try {
      await updateContactPhoto(ctx, personId, profileImageUrl, { keepExisting: Boolean(run) });
    } catch (error) {
      log?.error({ err: error }, "[enrich] Photo update failed, continuing");
    }
  }

  const fieldUpdates: Prisma.PeopleUpdateManyMutationInput = {};
  let gisPointEwkt: string | null | undefined;

  if (profileImageUrl) {
    fieldUpdates.updatedAt = new Date();
  }
  if (firstName !== undefined) {
    fieldUpdates.firstName =
      clampIdentityField("firstName", cleanPersonName(firstName)) || undefined;
  }
  if (middleName !== undefined) {
    fieldUpdates.middleName = clampIdentityField("middleName", cleanPersonName(middleName)) || null;
  }
  if (lastName !== undefined) {
    fieldUpdates.lastName = clampIdentityField("lastName", cleanPersonName(lastName)) || null;
  }

  if (headline && !person.headline) {
    fieldUpdates.headline = clampIdentityField("headline", headline) || null;
  }

  // A run keeps the user's location, so it does not spend a geocoder call on LinkedIn's.
  const newLocation = run && !isBlank(person.location) ? undefined : location;

  if (newLocation) {
    fieldUpdates.location = newLocation;
  }

  // Maps is a degraded feature, not a hidden one: the contact keeps its location text and is
  // saved without coordinates and without a timezone (ADR 0038 section 9).
  if (newLocation && !isMapsConfigured()) {
    log?.info(
      { personId },
      "[enrich] Maps is not available on this deployment, saving the contact without coordinates",
    );
  }

  if (newLocation && isMapsConfigured()) {
    try {
      const result = await getGeocoder().cachedGeocodeLocation(newLocation);
      if (result) {
        const { geo, timezone: tz } = result;
        if (geo.formattedLabel) {
          fieldUpdates.location = geo.formattedLabel;
        }
        gisPointEwkt = geo.locationEwkt;
        if (tz) {
          fieldUpdates.timezone = tz;
        }
      }
    } catch (error) {
      log?.error({ err: error }, "[enrich] Geocode failed, continuing without coordinates");
    }
  }

  if (Object.keys(fieldUpdates).length > 0 || gisPointEwkt !== undefined) {
    fieldUpdates.updatedAt = new Date();
    // Geocoding and the photo download are done, so the transaction holds database work only.
    await withSyncedWrite(ctx, async (sw) => {
      const all = { fields: fieldUpdates, gisPointEwkt };
      const write = run ? await onlyEmptyFields(sw, personId, all) : all;
      if (!write) {
        return;
      }
      await sw.db.people.updateMany({
        data: write.fields,
        where: { id: personId, userId: user.id },
      });

      if (write.gisPointEwkt) {
        await sw.db.$executeRaw`
          UPDATE people
          SET "gisPoint" = ST_GeogFromText(${write.gisPointEwkt}),
              updated_at = NOW()
          WHERE id = ${personId}::uuid AND user_id = ${user.id}::uuid
        `;
      }
      sw.touch("people", [personId]);
    });
  }

  log?.info(
    {
      educationCount: educationHistory?.length ?? 0,
      hasBio: Boolean(linkedinBio),
      personId,
      workHistoryCount: workHistory?.length ?? 0,
    },
    "[enrich] Enrichment complete",
  );

  if (run?.handle) {
    await run.recordItems([{ handle: run.handle, outcome: "enriched", personId }]);
  }

  return { success: true };
}
