import { requestSource } from "@bondery/helpers/boundary";
import { API_ROUTES } from "@bondery/helpers/globals/paths";
import { stepUpTokenResponseSchema } from "@bondery/schemas";
import { parseApiJsonResponse } from "@/lib/api/parseResponse";
import { getWebappRuntimeConfigSync } from "@/lib/platform/runtimeConfig.client";

const TRAILING_SLASHES = /\/+$/u;

/** POST /me/step-up on the API origin with the Better Auth cookie. Never BFF. */
export async function mintStepUpNonce(): Promise<string> {
  const config = getWebappRuntimeConfigSync();
  const apiBaseUrl = config.apiBaseUrl.replace(TRAILING_SLASHES, "");
  const response = await fetch(`${apiBaseUrl}${API_ROUTES.ME_STEP_UP}`, {
    credentials: "include",
    method: "POST",
  });
  const body = await parseApiJsonResponse(
    response,
    stepUpTokenResponseSchema,
    requestSource(API_ROUTES.ME_STEP_UP, "POST"),
  );
  return body.token;
}
