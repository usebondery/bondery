import "server-only";

import { endServerSession } from "@/lib/auth/endServerSession";
import { type AuthenticatedRequestSession, getRequestSession } from "@/lib/auth/getRequestSession";

/**
 * The session of the request, or a redirect to the page that fits how it ended.
 *
 * Each layout that needs a session calls this itself. Next.js renders nested layouts side by side,
 * so an inner layout must not rely on the redirect of the outer one.
 */
export async function requireRequestSession(): Promise<AuthenticatedRequestSession> {
  const session = await getRequestSession();
  if (session.kind === "authenticated") {
    return session;
  }
  return endServerSession(
    session.kind === "account_deleted" ? "account_deleted" : "session_expired",
  );
}
