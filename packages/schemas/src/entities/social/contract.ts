import type { z } from "zod";
import type { socialHandleInputSchema, socialPlatformSchema } from "#entities/social/schema.js";
import type { SocialHandleInput, SocialPlatform } from "#entities/social/types.js";
import type { Assert, IsEqual } from "#internal/type-equality.js";

export type _SocialPlatform = Assert<IsEqual<SocialPlatform, z.infer<typeof socialPlatformSchema>>>;
export type _SocialHandleInput = Assert<
  IsEqual<SocialHandleInput, z.input<typeof socialHandleInputSchema>>
>;
