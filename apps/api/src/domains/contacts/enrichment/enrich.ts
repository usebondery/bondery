import type { Prisma } from "@bondery/db";
import { cleanPersonName } from "@bondery/helpers/name";
import type { EnrichContactRequest } from "@bondery/schemas";
import { clampIdentityField } from "../../../lib/contacts/clamp-identity.js";
import {
  updateContactPhoto,
  uploadAllLinkedInLogos,
  upsertLinkedInHistory,
} from "../../../lib/import/linkedin-helpers.js";
import { getGeocoder } from "../../../lib/integrations/mapy.js";
import { isMapsConfigured } from "../../../lib/integrations/mapy-client.js";
import { checkContactUpdateConflict } from "../../../lib/sync/conflict.js";
import { withSyncedWrite } from "../../../lib/sync/synced-write.js";
import { type DomainContext, DomainError } from "../../_shared/context.js";
import { domainDb } from "../../_shared/domain-db.js";

export async function enrichContact(
  ctx: DomainContext,
  personId: string,
  input: EnrichContactRequest,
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
    select: { id: true },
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

  try {
    await uploadAllLinkedInLogos(user.id, workHistory, educationHistory);
  } catch (error) {
    log?.error({ err: error }, "[enrich] Logo upload failed, continuing");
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

  // Logos and geocoding are done, so the transaction holds database work only.
  await withSyncedWrite(ctx, async (sw) => {
    await checkContactUpdateConflict(sw.db, sw.userId, personId, undefined);
    await upsertLinkedInHistory(sw.db, {
      educationHistory,
      linkedinBio,
      personId,
      userId: sw.userId,
      workHistory,
    });

    if (headline) {
      const locked = await sw.db.people.findFirst({
        select: { headline: true },
        where: { id: personId, userId: sw.userId },
      });
      if (!locked?.headline) {
        fieldUpdates.headline = clampIdentityField("headline", headline) || null;
      }
    }

    if (Object.keys(fieldUpdates).length === 0 && gisPointEwkt === undefined) {
      return;
    }
    fieldUpdates.updatedAt = new Date();
    await sw.db.people.updateMany({
      data: fieldUpdates,
      where: { id: personId, userId: sw.userId },
    });

    if (gisPointEwkt) {
      await sw.db.$executeRaw`
        UPDATE people
        SET "gisPoint" = ST_GeogFromText(${gisPointEwkt}),
            updated_at = NOW()
        WHERE id = ${personId}::uuid AND user_id = ${sw.userId}::uuid
      `;
    }
    sw.touch("people", [personId]);
  });

  // After the commit: a photo that fails must not undo the saved fields.
  if (profileImageUrl) {
    try {
      await updateContactPhoto(ctx, personId, profileImageUrl);
    } catch (error) {
      log?.error({ err: error }, "[enrich] Photo update failed, continuing");
    }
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
  return { success: true };
}
