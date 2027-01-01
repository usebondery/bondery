import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { getRequestSession } from "@/lib/auth/getRequestSession";
import { signOutStaleServerSession } from "@/lib/auth/resolveServerSession";
import { redirectRoute } from "@/lib/navigation/redirect/route";
import { routeAssert } from "@/lib/navigation/route/assert";
import { GoodbyeClient } from "./GoodbyeClient";

/**
 * Where a person lands after they delete their account. Someone who is logged in goes to Home.
 *
 * Asks the API and not only the cookie. A cookie can outlive its account, and Home would send it
 * back here.
 */
export default async function GoodbyePage() {
  const session = await getRequestSession();
  if (session.kind === "authenticated") {
    redirectRoute(routeAssert(WEBAPP_ROUTES.HOME));
  }

  // The session of a deleted account is stale. Drop its cookies here too.
  await signOutStaleServerSession();

  return <GoodbyeClient />;
}
