import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { resolveServerSession, signOutStaleServerSession } from "@/lib/auth/resolveServerSession";
import { redirectRoute } from "@/lib/navigation/redirect/route";
import { routeAssert } from "@/lib/navigation/route/assert";
import { GoodbyeClient } from "./GoodbyeClient";

/** Where a person lands after they delete their account. Someone who is logged in goes to Home. */
export default async function GoodbyePage() {
  const session = await resolveServerSession();
  if (session.status === "ok") {
    redirectRoute(routeAssert(WEBAPP_ROUTES.HOME));
  }

  // The session of a deleted account is stale. Drop its cookies here too.
  await signOutStaleServerSession();

  return <GoodbyeClient />;
}
