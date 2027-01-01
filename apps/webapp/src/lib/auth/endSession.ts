"use client";

import { WEBAPP_ROUTES, WEBSITE_ROUTES } from "@bondery/helpers/globals/paths";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { captureEvent, posthog } from "@/lib/analytics/client";
import { createWebappAuthClient } from "@/lib/auth/client";
import { buildLoginUrl, getClientReturnPathForLogin } from "@/lib/auth/returnIntent";
import { createSessionEndGuard, type EndSessionReason } from "@/lib/auth/sessionEndGuard";
import { resetState } from "@/lib/extension/enrichBatchStore";
import { statusNotificationsStore } from "@/lib/extension/statusNotificationsStore";

const sessionEndGuard = createSessionEndGuard();

function resolveRedirectTo(reason: EndSessionReason, redirectTo?: string): string {
  if (redirectTo !== undefined) {
    return redirectTo;
  }

  if (reason === "session_expired") {
    return buildLoginUrl(getClientReturnPathForLogin());
  }

  if (reason === "account_deleted") {
    return WEBAPP_ROUTES.GOODBYE;
  }

  return WEBSITE_ROUTES.LOGIN;
}

export type EndSessionOptions = {
  reason: EndSessionReason;
  redirectTo?: string;
};

/**
 * Ends the authenticated client session: cancels and clears caches, resets
 * module stores, dismisses UI chrome, signs out of Better Auth + the webapp
 * BFF session, and hard-navigates to login, or to the goodbye page after a deletion. Idempotent — safe to call more than once.
 */
export async function endSession({ reason, redirectTo }: EndSessionOptions): Promise<void> {
  if (typeof window === "undefined" || !sessionEndGuard.claim(reason)) {
    return;
  }

  const destination = resolveRedirectTo(reason, redirectTo);

  try {
    const { getQueryClient } = await import("@/lib/query/client");
    const queryClient = getQueryClient();
    await queryClient.cancelQueries();
    queryClient.clear();
  } catch {
    // Continue teardown if query cache cleanup fails.
  }

  try {
    resetState();
  } catch {
    // Continue teardown if enrich store reset fails.
  }

  try {
    notifications.clean();
    notifications.clean(statusNotificationsStore);
  } catch {
    // Continue teardown if notification cleanup fails.
  }

  try {
    modals.closeAll();
  } catch {
    // Continue teardown if modal cleanup fails.
  }

  try {
    sessionStorage.removeItem("bondery:auth:session_create_fired");
  } catch {
    // Continue teardown if session storage cleanup fails.
  }

  try {
    captureEvent("auth:session_end");
    posthog.reset();
  } catch {
    // Continue teardown if analytics cleanup fails.
  }

  try {
    await fetch("/api/session/logout", { method: "POST" });
  } catch {
    // Continue teardown if BFF cookie clear fails.
  }

  try {
    const authClient = createWebappAuthClient();
    if (reason === "user_initiated") {
      await authClient.signOut();
    }
    // Cookie is meant to survive logout so login can show "Last used".
    // Account deletion is the teardown that should expire it.
    if (reason === "account_deleted") {
      authClient.clearLastUsedLoginMethod();
    }
  } catch {
    // Continue teardown if Better Auth client cleanup fails.
  }

  window.location.replace(destination);
}

/**
 * Deletes the account, then ends the session on the goodbye page. Rethrows when the deletion fails,
 * except when the session ended meanwhile: then the person has to sign in again.
 */
export async function deleteAccountAndEndSession(
  deleteAccount: () => Promise<void>,
): Promise<void> {
  sessionEndGuard.startAccountDeletion();
  try {
    await deleteAccount();
  } catch (error) {
    if (!sessionEndGuard.abandonAccountDeletion()) {
      throw error;
    }
    await endSession({ reason: "session_expired" });
    return;
  }
  await endSession({ reason: "account_deleted" });
}
