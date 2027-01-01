import { API_ROUTES } from "@bondery/helpers/globals/paths";
import { fetchWithDeadline } from "@bondery/helpers/http/fetch-with-deadline";
import { parseApiJsonResponse } from "@/lib/api/parseResponse";
import { SMALL_REQUEST_TIMEOUT_MS } from "@/lib/api/requestTimeouts";
import { getWebappRuntimeConfigSync } from "@/lib/platform/runtimeConfig.client";

const TRAILING_SLASHES = /\/+$/u;

/** POST /me/step-up on the API origin with the Better Auth cookie. Never BFF. */
export async function mintStepUpNonce(): Promise<string> {
  const config = getWebappRuntimeConfigSync();
  const apiBaseUrl = config.apiBaseUrl.replace(TRAILING_SLASHES, "");
  const response = await fetchWithDeadline(
    `${apiBaseUrl}${API_ROUTES.ME_STEP_UP}`,
    {
      credentials: "include",
      method: "POST",
    },
    { timeoutMs: SMALL_REQUEST_TIMEOUT_MS },
  );
  const body = await parseApiJsonResponse<{ token: string }>(response);
  if (typeof body.token !== "string" || body.token.length === 0) {
    throw new Error("Step-up token missing");
  }
  return body.token;
}
