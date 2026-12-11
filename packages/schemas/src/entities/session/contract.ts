import type { z } from "zod";
import type { userSessionDataSchema, userSessionResponseSchema } from "#entities/session/schema.js";
import type { UserSessionData, UserSessionResponse } from "#entities/session/types.js";
import type { Assert, IsEqual } from "#internal/type-equality.js";

export type _UserSessionData = Assert<
  IsEqual<UserSessionData, z.infer<typeof userSessionDataSchema>>
>;
export type _UserSessionResponse = Assert<
  IsEqual<UserSessionResponse, z.infer<typeof userSessionResponseSchema>>
>;
