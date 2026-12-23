import type { z } from "zod";
import type { featureAvailabilitySchema, featuresResponseSchema } from "#features/schema.js";
import type { FeatureAvailability, FeaturesResponse } from "#features/types.js";
import type { Assert, IsEqual } from "#internal/type-equality.js";

export type _FeatureAvailability = Assert<
  IsEqual<FeatureAvailability, z.infer<typeof featureAvailabilitySchema>>
>;

export type _FeaturesResponse = Assert<
  IsEqual<FeaturesResponse, z.infer<typeof featuresResponseSchema>>
>;
