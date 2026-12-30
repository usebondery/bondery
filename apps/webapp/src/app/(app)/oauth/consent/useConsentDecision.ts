import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate } from "@bondery/mantine-next";
import { notifications } from "@mantine/notifications";
import { useState } from "react";
import type { McpAccessLevel } from "@/lib/auth/mcp-access";
import { redirectLeavesPage, submitOAuthConsent } from "@/lib/auth/oauth-consent-submit";
import { useOAuthConsentTranslations } from "@/lib/i18n/generated/hooks";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";
import type { OAuthConsentRequest } from "./useOAuthConsentRequest";

/** Long enough to see the line close and the check appear (0.7 s), and to read the title. */
const CONNECTED_PAUSE_MS = 1400;

type ConsentDecisionValue = "approve" | "deny";

type ConsentPhase =
  | { name: "asking" }
  | { name: "connected"; isLeaving: boolean }
  | { name: "denied" }
  | { decision: ConsentDecisionValue; name: "submitting" };

/** Sends the answer of the person, shows the result, and then returns to the app. */
function useConsentDecision(request: OAuthConsentRequest | null) {
  const t = useOAuthConsentTranslations();
  const { apiBaseUrl } = useWebappRuntimeConfig();
  const [phase, setPhase] = useState<ConsentPhase>({ name: "asking" });

  const submit = async (decision: ConsentDecisionValue, permission: McpAccessLevel) => {
    if (!request) {
      return;
    }

    setPhase({ decision, name: "submitting" });
    try {
      const redirectUrl = await submitOAuthConsent({
        accept: decision === "approve",
        apiBaseUrl,
        isMcp: request.isMcp,
        oauthQuery: request.oauthQuery,
        permission,
        requestedScope: request.scope,
      });
      const isLeaving = redirectLeavesPage(redirectUrl);

      if (decision === "approve") {
        setPhase({ isLeaving, name: "connected" });
        await new Promise((resolve) => {
          window.setTimeout(resolve, CONNECTED_PAUSE_MS);
        });
      } else if (!isLeaving) {
        setPhase({ name: "denied" });
      }
      window.location.href = redirectUrl;
    } catch {
      setPhase({ name: "asking" });
      notifications.show(
        errorNotificationTemplate({
          description: t("UnexpectedError"),
          title: t("ErrorTitle"),
        }),
      );
    }
  };

  const decide = (decision: ConsentDecisionValue, permission: McpAccessLevel) =>
    detachPromise(submit(decision, permission));

  return { decide, phase };
}

export { type ConsentDecisionValue, type ConsentPhase, useConsentDecision };
