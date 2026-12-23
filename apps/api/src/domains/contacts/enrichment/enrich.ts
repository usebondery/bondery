import type { Prisma } from "@bondery/db";
import { cleanPersonName } from "@bondery/helpers/name";
import type { EnrichContactRequest } from "@bondery/schemas";
import type { BridgeRunIngestContext } from "../../../lib/bridge/run-context.js";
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
    select: { headline: true, id: true, location: true },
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

  if (profileImageUrl) {
    try {
      await updateContactPhoto(ctx, personId, profileImageUrl);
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
    fieldUpdates.firstName = cleanPersonName(firstName) || undefined;
  }
  if (middleName !== undefined) {
    fieldUpdates.middleName = cleanPersonName(middleName) || null;
  }
  if (lastName !== undefined) {
    fieldUpdates.lastName = cleanPersonName(lastName) || null;
  }

  if (headline && !person.headline) {
    fieldUpdates.headline = headline;
  }

  if (location) {
    fieldUpdates.location = location;
  }

  // Maps is a degraded feature, not a hidden one: the contact keeps its location text and is
  // saved without coordinates and without a timezone (ADR 0038 section 9).
  if (location && !isMapsConfigured()) {
    log?.info(
      { personId },
      "[enrich] Maps is not available on this deployment, saving the contact without coordinates",
    );
  }

  if (location && isMapsConfigured()) {
    try {
      const result = await getGeocoder().cachedGeocodeLocation(location);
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
      await sw.db.people.updateMany({
        data: fieldUpdates,
        where: { id: personId, userId: user.id },
      });

      if (gisPointEwkt) {
        await sw.db.$executeRaw`
          UPDATE people
          SET "gisPoint" = ST_GeogFromText(${gisPointEwkt}),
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
