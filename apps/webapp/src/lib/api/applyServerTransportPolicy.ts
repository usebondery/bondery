import {
  buildApiErrorFromResponse,
  type SessionEndReason,
  sessionEndReasonFromError,
} from "@bondery/helpers/api";
import { WEBAPP_ROUTES, WEBSITE_ROUTES } from "@bondery/helpers/globals/paths";
import { headers } from "next/headers";
import { isApiUnavailableError, isApiUnavailableResponseStatus } from "@/lib/api/availability";
import { endServerSession } from "@/lib/auth/endServerSession";
import { getRequestReturnPathForLogin, parseReturnIntent } from "@/lib/auth/returnIntent";
import { sessionEndReasonFromResponse } from "@/lib/auth/unauthorized";
import { redirectRoute } from "@/lib/navigation/redirect/route";
import { routeAssert } from "@/lib/navigation/route/assert";

async function getPathname(): Promise<string> {
  const headersList = await headers();
  return headersList.get("x-pathname") ?? "";
}

function isOnLoginRoute(pathname: string): boolean {
  return pathname.startsWith(WEBSITE_ROUTES.LOGIN);
}

function isOnUnavailableRoute(pathname: string): boolean {
  return pathname.startsWith(WEBAPP_ROUTES.UNAVAILABLE);
}

async function applySessionEndPolicy(
  reason: SessionEndReason,
  errorToRethrow?: unknown,
): Promise<never> {
  const pathname = await getPathname();
  if (isOnLoginRoute(pathname)) {
    if (errorToRethrow !== undefined) {
      throw errorToRethrow;
    }
    redirectRoute(routeAssert(WEBAPP_ROUTES.LOGIN));
  }

  if (reason === "account_deleted") {
    return endServerSession(reason);
  }

  const headersList = await headers();

  if (isOnUnavailableRoute(pathname)) {
    const search = headersList.get("x-search") ?? "";
    const forwardedRedirect = parseReturnIntent(
      new URLSearchParams(search.startsWith("?") ? search.slice(1) : search),
    );
    if (forwardedRedirect) {
      return endServerSession(reason, forwardedRedirect);
    }
  }

  return endServerSession(reason, getRequestReturnPathForLogin(headersList) ?? undefined);
}

async function applyUnavailablePolicy(error: unknown): Promise<never> {
  if (error instanceof Error) {
    throw error;
  }
  throw new Error("Service unavailable");
}

/** Apply global session/outage policy for thrown transport errors (server RSC). */
export async function applyServerTransportErrorPolicy(error: unknown): Promise<never> {
  const reason = sessionEndReasonFromError(error);
  if (reason) {
    return applySessionEndPolicy(reason, error);
  }

  if (isApiUnavailableError(error)) {
    return applyUnavailablePolicy(error);
  }

  throw error;
}

/** Apply global session/outage policy for raw fetch Response objects (server RSC). */
export async function applyServerTransportResponsePolicy(response: Response): Promise<void> {
  const reason = await sessionEndReasonFromResponse(response);
  if (reason) {
    await applySessionEndPolicy(reason);
    return;
  }

  if (!isApiUnavailableResponseStatus(response.status)) {
    return;
  }

  const text = await response.text();
  throw buildApiErrorFromResponse({
    bodyText: text,
    status: response.status,
  });
}
