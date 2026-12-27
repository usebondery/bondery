import { z } from "zod";
import { createdAtSchema, makePaginatedListResponseSchema } from "#entities/_shared/schema.js";
import { paginationQuerySchema } from "#http/schema.js";

const BRIDGE_PEOPLE_SEARCH_MAX_LENGTH = 200;

const BRIDGE_PROFILE_RESULT_VALUES = ["failed", "saved"] as const;

type BridgeProfileResult = (typeof BRIDGE_PROFILE_RESULT_VALUES)[number];

interface BridgeSyncedPerson {
  added: boolean;
  avatar: string | null;
  firstName: string;
  headline: string | null;
  id: string;
  lastName: string | null;
  profile: BridgeProfileResult | null;
  syncedAt: string;
}

const bridgeSyncedPersonSchema = z
  .object({
    added: z
      .boolean()
      .describe("True when a run created this person. False when the person was here before."),
    avatar: z.string().nullable().describe("Photo URL. Null when the person has no photo."),
    firstName: z.string().describe("First name"),
    headline: z.string().nullable().describe("Headline. Null when the person has none."),
    id: z.uuid().describe("Person identifier"),
    lastName: z.string().nullable().describe("Last name. Null when the person has none."),
    profile: z
      .enum(BRIDGE_PROFILE_RESULT_VALUES)
      .nullable()
      .describe(
        "Result of the newest attempt to read the LinkedIn profile. Null when no run tried.",
      ),
    syncedAt: createdAtSchema.describe("Time of the newest record of this person in any run"),
  })
  .meta({ title: "BridgeSyncedPerson" }) satisfies z.ZodType<BridgeSyncedPerson>;

const bridgeSyncedPeopleQuerySchema = paginationQuerySchema
  .extend({
    search: z
      .string()
      .trim()
      .max(BRIDGE_PEOPLE_SEARCH_MAX_LENGTH)
      .optional()
      .describe("Text to match against the name"),
  })
  .describe("Name filter and offset page for the people that the Bridge synced");

const bridgeSyncedPeopleResponseSchema = makePaginatedListResponseSchema(
  "people",
  bridgeSyncedPersonSchema,
);

export type { BridgeProfileResult, BridgeSyncedPerson };
export {
  BRIDGE_PEOPLE_SEARCH_MAX_LENGTH,
  bridgeSyncedPeopleQuerySchema,
  bridgeSyncedPeopleResponseSchema,
  bridgeSyncedPersonSchema,
};
