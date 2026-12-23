import type { z } from "zod";
import type { Assert, IsEqual } from "#internal/type-equality.js";
import type { channelTypeSchema, phoneTypeSchema } from "#primitives/channel/schema.js";
import type { ChannelType, PhoneType } from "#primitives/channel/types.js";

export type _ChannelType = Assert<IsEqual<ChannelType, z.infer<typeof channelTypeSchema>>>;
export type _PhoneType = Assert<IsEqual<PhoneType, z.infer<typeof phoneTypeSchema>>>;
