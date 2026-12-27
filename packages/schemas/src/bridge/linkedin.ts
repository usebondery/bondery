import { z } from "zod";
import {
  BRIDGE_ENRICHMENTS_PER_RUN,
  LINKEDIN_CONNECTIONS_BATCH_MAX,
  LINKEDIN_HANDLE_MAX_LENGTH,
  LINKEDIN_PHOTO_URL_MAX_LENGTH,
} from "#bridge/limits.js";
import { CONTACT_FIELD_MAX_LENGTHS } from "#constants/index.js";
import { createdAtSchema } from "#entities/_shared/schema.js";
import { enrichContactRequestSchema } from "#entities/import/schema.js";
import type { EnrichContactRequest } from "#entities/import/types.js";

const LINKEDIN_SECTION_IDS = ["bio", "education", "identity", "location", "workHistory"] as const;

const LINKEDIN_SECTION_STATUS_VALUES = [
  "blocked",
  "empty",
  "failed",
  "layout-drift",
  "ok",
] as const;

type LinkedInSectionId = (typeof LINKEDIN_SECTION_IDS)[number];
type LinkedInSectionStatus = (typeof LINKEDIN_SECTION_STATUS_VALUES)[number];

interface LinkedInConnectionItem {
  connectedAt: string;
  firstName: string;
  handle: string;
  headline: string | null;
  lastName: string;
  photoUrl: string | null;
}

interface LinkedInConnectionsBatchRequest {
  connections: LinkedInConnectionItem[];
}

type LinkedInEnrichmentSections = Record<LinkedInSectionId, LinkedInSectionStatus>;

interface LinkedInEnrichment extends EnrichContactRequest {
  completeness: number;
  sections: LinkedInEnrichmentSections;
}

interface BridgeRunEnrichmentRequest {
  enrichment: LinkedInEnrichment;
  handle: string;
}

interface BridgeRunEnrichmentFailureRequest {
  handle: string;
}

interface BridgeEnrichmentCandidatesResponse {
  handles: string[];
}

const linkedInHandleSchema = z
  .string()
  .trim()
  .min(1)
  .max(LINKEDIN_HANDLE_MAX_LENGTH)
  .describe("LinkedIn public handle");

const linkedInSectionStatusSchema = z
  .enum(LINKEDIN_SECTION_STATUS_VALUES)
  .describe("Whether this profile section was read");

const linkedInConnectionItemSchema = z
  .object({
    connectedAt: createdAtSchema.describe("Time LinkedIn recorded this connection"),
    firstName: z.string().max(CONTACT_FIELD_MAX_LENGTHS.firstName).describe("Given name"),
    handle: linkedInHandleSchema,
    headline: z
      .string()
      .max(CONTACT_FIELD_MAX_LENGTHS.headline)
      .nullable()
      .describe("Short role or description line. Null when LinkedIn has none."),
    lastName: z.string().max(CONTACT_FIELD_MAX_LENGTHS.lastName).describe("Family name"),
    photoUrl: z
      .string()
      .url()
      .max(LINKEDIN_PHOTO_URL_MAX_LENGTH)
      .nullable()
      .describe("Profile photo URL. Null when LinkedIn has none."),
  })
  .meta({ title: "LinkedInConnectionItem" }) satisfies z.ZodType<LinkedInConnectionItem>;

const linkedInConnectionsBatchRequestSchema = z.object({
  connections: z
    .array(linkedInConnectionItemSchema)
    .max(LINKEDIN_CONNECTIONS_BATCH_MAX)
    .describe("New connections to import. At most 100 items."),
}) satisfies z.ZodType<LinkedInConnectionsBatchRequest>;

const linkedInEnrichmentSectionsSchema = z
  .object({
    bio: linkedInSectionStatusSchema.describe("Status of the bio section"),
    education: linkedInSectionStatusSchema.describe("Status of the education section"),
    identity: linkedInSectionStatusSchema.describe("Status of the identity section"),
    location: linkedInSectionStatusSchema.describe("Status of the location section"),
    workHistory: linkedInSectionStatusSchema.describe("Status of the work history section"),
  })
  .meta({ title: "LinkedInEnrichmentSections" }) satisfies z.ZodType<LinkedInEnrichmentSections>;

const linkedInEnrichmentSchema = enrichContactRequestSchema
  .extend({
    completeness: z
      .number()
      .min(0)
      .max(1)
      .describe("Share of sections that are ok or empty, from 0 to 1"),
    sections: linkedInEnrichmentSectionsSchema.describe("Status of each profile section"),
  })
  .meta({ title: "LinkedInEnrichment" }) satisfies z.ZodType<LinkedInEnrichment>;

const bridgeRunEnrichmentRequestSchema = z.object({
  enrichment: linkedInEnrichmentSchema.describe("Profile fields and how complete each section is"),
  handle: linkedInHandleSchema,
}) satisfies z.ZodType<BridgeRunEnrichmentRequest>;

const bridgeRunEnrichmentFailureRequestSchema = z.strictObject({
  handle: linkedInHandleSchema,
}) satisfies z.ZodType<BridgeRunEnrichmentFailureRequest>;

const bridgeEnrichmentCandidatesResponseSchema = z.object({
  handles: z
    .array(linkedInHandleSchema)
    .max(BRIDGE_ENRICHMENTS_PER_RUN)
    .describe("LinkedIn handles of people to enrich, in order. Empty when there is nothing to do."),
}) satisfies z.ZodType<BridgeEnrichmentCandidatesResponse>;

export {
  BRIDGE_ENRICHMENTS_PER_RUN,
  LINKEDIN_CONNECTIONS_BATCH_MAX,
  LINKEDIN_HANDLE_MAX_LENGTH,
  LINKEDIN_PHOTO_URL_MAX_LENGTH,
} from "#bridge/limits.js";
export type {
  BridgeEnrichmentCandidatesResponse,
  BridgeRunEnrichmentFailureRequest,
  BridgeRunEnrichmentRequest,
  LinkedInConnectionItem,
  LinkedInConnectionsBatchRequest,
  LinkedInEnrichment,
  LinkedInSectionId,
  LinkedInSectionStatus,
};
export {
  bridgeEnrichmentCandidatesResponseSchema,
  bridgeRunEnrichmentFailureRequestSchema,
  bridgeRunEnrichmentRequestSchema,
  linkedInConnectionItemSchema,
  linkedInConnectionsBatchRequestSchema,
  linkedInEnrichmentSchema,
  linkedInSectionStatusSchema,
};
