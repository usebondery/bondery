"use client";

import type { ConnectArtState } from "@/components/auth/ConnectArt";
import { LoginBrandShell } from "@/components/auth/LoginBrandShell";
import { LoginHeading } from "@/components/auth/LoginHeading";
import type { OAuthFirstPartyClientIds } from "@/lib/auth/oauth-client-display";
import { useOAuthConsentTranslations } from "@/lib/i18n/generated/hooks";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";
import { ConsentForm } from "./ConsentForm";
import { ConsentResult } from "./ConsentResult";
import { type ConsentPhase, useConsentDecision } from "./useConsentDecision";
import { useOAuthConsentRequest } from "./useOAuthConsentRequest";

function connectArtState(phase: ConsentPhase): ConnectArtState {
  switch (phase.name) {
    case "connected":
      return "connected";
    case "denied":
      return "failed";
    case "submitting":
      return phase.decision === "approve" ? "connecting" : "idle";
    default:
      return "idle";
  }
}

/**
 * OAuth 2.1 consent page for the API authorization server (Better Auth).
 *
 * The AS redirects here with a signed `oauth_query` continuation on the URL.
 */
export function OAuthConsentClient(firstPartyIds: OAuthFirstPartyClientIds) {
  const t = useOAuthConsentTranslations();
  const { websiteUrl } = useWebappRuntimeConfig();
  const state = useOAuthConsentRequest(firstPartyIds);
  const { decide, phase } = useConsentDecision(state.status === "ready" ? state.request : null);

  if (state.status === "failed") {
    return (
      <LoginBrandShell connect={{ state: "failed" }} websiteUrl={websiteUrl}>
        <LoginHeading title={t("FailedTitle")}>{t("FailedText")}</LoginHeading>
      </LoginBrandShell>
    );
  }

  if (state.status === "loading") {
    return (
      <LoginBrandShell connect={{ app: state.app, state: "idle" }} loading websiteUrl={websiteUrl}>
        {null}
      </LoginBrandShell>
    );
  }

  const { request } = state;
  const isAnswered = phase.name === "connected" || phase.name === "denied";
  return (
    <LoginBrandShell
      connect={{ app: request.app, state: connectArtState(phase) }}
      hasPhoneFooter={!isAnswered}
      isCompact={request.isLoopback}
      websiteUrl={websiteUrl}
    >
      {isAnswered ? (
        <ConsentResult
          app={request.client.name}
          isConnected={phase.name === "connected"}
          isLeaving={phase.name === "connected" && phase.isLeaving}
        />
      ) : (
        <ConsentForm
          onDecide={decide}
          request={request}
          submitting={phase.name === "submitting" ? phase.decision : null}
        />
      )}
    </LoginBrandShell>
  );
}
