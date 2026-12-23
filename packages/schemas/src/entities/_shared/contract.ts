import type { z } from "zod";
import type { paginationMetaSchema } from "#entities/_shared/schema.js";
import type { PaginationMeta } from "#entities/_shared/types.js";
import type { Assert, IsEqual } from "#internal/type-equality.js";

export type _PaginationMeta = Assert<IsEqual<PaginationMeta, z.infer<typeof paginationMetaSchema>>>;
