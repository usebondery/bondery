import { z } from "zod";
import type { ChannelType, PhoneType } from "#primitives/channel/types.js";

/** Email category enum. */
export const channelTypeSchema = z
  .enum(["home", "work"])
  .describe("Email category, such as home or work") satisfies z.ZodType<ChannelType>;

/** Phone category enum. Phones add "mobile" next to the email categories. */
export const phoneTypeSchema = z
  .enum(["mobile", "home", "work"])
  .describe("Phone category: mobile, home, or work") satisfies z.ZodType<PhoneType>;
