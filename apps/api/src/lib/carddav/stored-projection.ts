import { parseBoundary } from "@bondery/helpers/boundary";
import { IMPORTANT_DATE_TYPES } from "@bondery/schemas";
import type { CardProjection } from "@bondery/vcard";
import { z } from "zod";

const cardProjectionSchema: z.ZodType<CardProjection> = z.object({
  addresses: z.array(
    z.object({
      city: z.string(),
      country: z.string(),
      label: z.string(),
      line1: z.string(),
      line2: z.string(),
      postalCode: z.string(),
      state: z.string(),
      type: z.enum(["home", "work", "other"]),
    }),
  ),
  birthday: z.string().nullable(),
  // A version row from before these three fields holds none of them.
  categories: z.array(z.string()).default([]),
  emails: z.array(
    z.object({ preferred: z.boolean(), type: z.enum(["home", "work"]), value: z.string() }),
  ),
  headline: z.object({ org: z.string().nullable(), title: z.string().nullable() }),
  language: z.string().nullable().default(null),
  messengers: z.array(z.object({ handle: z.string(), platform: z.enum(["whatsapp", "signal"]) })),
  name: z.object({ first: z.string(), last: z.string(), middle: z.string() }),
  otherDates: z.array(
    z.object({ date: z.string(), note: z.string(), type: z.enum(IMPORTANT_DATE_TYPES) }),
  ),
  phones: z.array(
    z.object({
      preferred: z.boolean(),
      type: z.enum(["mobile", "home", "work"]),
      value: z.string(),
    }),
  ),
  photoVersion: z.string().nullable(),
  socialProfiles: z.array(
    z.object({ handle: z.string(), platform: z.enum(["linkedin", "instagram", "facebook"]) }),
  ),
  timezone: z.string().nullable().default(null),
  websites: z.array(z.string()),
});

/** Reads `carddav_card_versions.projection`, or throws `BoundaryDataError`. */
export function parseStoredProjection(value: unknown): CardProjection {
  return parseBoundary(value, cardProjectionSchema, "carddav_card_versions.projection");
}
