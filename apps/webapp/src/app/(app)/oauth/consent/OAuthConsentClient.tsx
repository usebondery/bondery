"use client";

import { LoginBrandShell } from "@/components/auth/LoginBrandShell";
import { LoginHeading } from "@/components/auth/LoginHeading";
import type { OAuthFirstPartyClientIds } from "@/lib/auth/oauth-client-display";
import { useOAuthConsentTranslations } from "@/lib/i18n/generated/hooks";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";
import { ConsentForm } from "./ConsentForm";
import { useOAuthConsentRequest } from "./useOAuthConsentRequest";

/**
 * OAuth 2.1 consent page for the API authorization server (Better Auth).
 *
 * The AS redirects here with a signed `oauth_query` continuation on the URL.
 */
export function OAuthConsentClient(firstPartyIds: OAuthFirstPartyClientIds) {
  const t = useOAuthConsentTranslations();
  const { websiteUrl } = useWebappRuntimeConfig();
  const state = useOAuthConsentRequest(firstPartyIds);

  if (state.status === "loading") {
    return (
      <LoginBrandShell art="connect" loading websiteUrl={websiteUrl}>
        {null}
      </LoginBrandShell>
    );
  }

  if (state.status === "failed") {
    return (
      <LoginBrandShell art="connect-failed" websiteUrl={websiteUrl}>
        <LoginHeading title={t("FailedTitle")}>{t("FailedText")}</LoginHeading>
      </LoginBrandShell>
    );
  }

  const { request } = state;
  return (
    <LoginBrandShell
      art={request.isChromeExtension ? "browser" : "connect"}
      artApp={request.app}
      hasPhoneFooter
      isCompact={request.isLoopback}
      websiteUrl={websiteUrl}
    >
      <ConsentForm request={request} />
    </LoginBrandShell>
  );
}
