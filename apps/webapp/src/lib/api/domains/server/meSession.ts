import "server-only";

import { readJson, requestSource } from "@bondery/helpers/boundary";
import { userSessionResponseSchema } from "@bondery/schemas";
import { isApiUnavailableResponseStatus } from "@/lib/api/availability";
import { joinApiUrl, resolveServerApiBaseUrl } from "@/lib/api/resolveServerApiUrl";
import {
  ME_SESSION_API_PATH,
  type MeSessionData,
  parseMeSession,
} from "@/lib/api/resources/meSession";
import { serverApiFetch } from "@/lib/api/server";
import { sessionEndReasonFromResponse } from "@/lib/auth/unauthorized";

async function probeMeSessionResponse(response: Response): Promise<MeSessionProbeResult> {
  if (response.status === 401) {
    const reason = await sessionEndReasonFromResponse(response);
    return { status: reason === "account_deleted" ? "account_deleted" : "unauthorized" };
  }

  if (isApiUnavailableResponseStatus(response.status)) {
    return { status: "unavailable" };
  }

  if (response.ok) {
    const result = await readJson(
      response,
      userSessionResponseSchema,
      requestSource(ME_SESSION_API_PATH),
    );
    return {
      session: parseMeSession(result),
      status: "ok",
    };
  }

  return { status: "unavailable" };
}

export type MeSessionProbeResult =
  | { status: "account_deleted" }
  | { status: "ok"; session: MeSessionData }
  | { status: "unauthorized" }
  | { status: "unavailable" };

/** Routing probe with an explicit bearer token (avoids resolveServerSession recursion). */
export async function probeMeSessionWithAccessToken(
  accessToken: string,
): Promise<MeSessionProbeResult> {
  try {
    const response = await fetch(joinApiUrl(resolveServerApiBaseUrl(), ME_SESSION_API_PATH), {
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    return await probeMeSessionResponse(response);
  } catch {
    return { status: "unavailable" };
  }
}

/** Routing probe: tri-state outcome without transport redirects. */
export async function probeMeSessionServer(): Promise<MeSessionProbeResult> {
  try {
    const response = await serverApiFetch(ME_SESSION_API_PATH, undefined, {
      cache: "no-store",
      transportPolicy: false,
    });

    return await probeMeSessionResponse(response);
  } catch {
    return { status: "unavailable" };
  }
}
