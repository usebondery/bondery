import { z } from "zod";
import { FEATURE_IDS, FEATURE_REASONS, FEATURE_STATES } from "#features/constants.js";
import type { FeatureAvailability, FeaturesResponse } from "#features/types.js";

export const featureIdSchema = z.enum(FEATURE_IDS);

export const featureStateSchema = z.enum(FEATURE_STATES);

export const featureReasonSchema = z.enum(FEATURE_REASONS);

export const featureAvailabilitySchema = z
  .object({
    id: featureIdSchema.describe("The optional feature this entry describes"),
    reason: featureReasonSchema.describe("Stable code for why the feature is in this state"),
    state: featureStateSchema.describe(
      "available when the feature works on this deployment; disabled, unconfigured or unlicensed when it does not",
    ),
  })
  .strict() satisfies z.ZodType<FeatureAvailability>;

export const featureAvailabilityListSchema = z.array(featureAvailabilitySchema);

export const featuresResponseSchema = z
  .object({
    features: featureAvailabilityListSchema.describe(
      "Every optional feature, resolved for this deployment",
    ),
  })
  .strict()
  .meta({
    example: {
      features: [
        { id: "address-lookup", reason: "available", state: "available" },
        { id: "ai-chat", reason: "available", state: "available" },
        { id: "analytics", reason: "configuration_missing", state: "unconfigured" },
        { id: "billing", reason: "operator_disabled", state: "disabled" },
      ],
    },
  }) satisfies z.ZodType<FeaturesResponse>;
