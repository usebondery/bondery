import type { z } from "zod";
import type { Assert, IsEqual } from "#internal/type-equality.js";
import type { hexColorSchema } from "#primitives/color/schema.js";
import type { HexColor } from "#primitives/color/types.js";

export type _HexColor = Assert<IsEqual<HexColor, z.infer<typeof hexColorSchema>>>;
