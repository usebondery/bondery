import type { z } from "zod";
import type { Assert, IsEqual } from "#internal/type-equality.js";
import type { supportedLocaleSchema } from "#locale/supported-locale/schema.js";
import type { SupportedLocale } from "#locale/supported-locale/types.js";

export type _SupportedLocale = Assert<
  IsEqual<SupportedLocale, z.infer<typeof supportedLocaleSchema>>
>;
