import type { SessionEndReason } from "@bondery/helpers/api";
import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { headers } from "next/headers";
import { signOutServerSession } from "@/lib/auth/resolveServerSession";
import { getRequestReturnPathForLogin, type SafeAppReturnPath } from "@/lib/auth/returnIntent";
import { redirectRoute } from "@/lib/navigation/redirect/route";
import { routeAssert } from "@/lib/navigation/route/assert";
import { routeLogin } from "@/lib/navigation/route/login";

/**
 * Ends the session during a server render and redirects: to login, or to the goodbye page when the
 * account is deleted. Server-side counterpart to `endSession`.
 */
export async function endServerSession(
  reason: SessionEndReason,
  returnPath?: SafeAppReturnPath,
): Promise<never> {
  await signOutServerSession();

  if (reason === "account_deleted") {
    redirectRoute(routeAssert(WEBAPP_ROUTES.GOODBYE));
  }
  redirectRoute(routeLogin(returnPath ?? getRequestReturnPathForLogin(await headers())));
}
