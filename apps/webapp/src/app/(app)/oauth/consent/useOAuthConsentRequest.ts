"use client";

import { detachPromise } from "@bondery/helpers/async";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createWebappAuthClient } from "@/lib/auth/client";
import { type ConsentAccount, resolveConsentAccount } from "@/lib/auth/consent-account";
import { buildOAuthLoginHref } from "@/lib/auth/magic-link-urls";
import { type ConnectApp, resolveOAuthClientApp } from "@/lib/auth/oauth-client-app";
import {
  type OAuthClientDisplay,
  type OAuthFirstPartyClientIds,
  resolveOAuthClientDisplay,
} from "@/lib/auth/oauth-client-display";
import { redirectUriIsLoopback } from "@/lib/auth/oauth-consent-client";
import { resolveOAuthConsentRequestDetails } from "@/lib/auth/oauth-consent-request";
import { splitScopes } from "@/lib/auth/oauth-consent-submit";
import { buildSignedOAuthQuery } from "@/lib/auth/signedOAuthQuery";
import { useOAuthConsentTranslations } from "@/lib/i18n/generated/hooks";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";

type OAuthConsentRequest = {
  account: ConsentAccount;
  /** Known app, for its logo. */
  app: ConnectApp | undefined;
  client: OAuthClientDisplay;
  isLoopback: boolean;
  isMcp: boolean;
  oauthQuery: string;
  scope: string;
};

type OAuthConsentRequestState =
  | { status: "failed" }
  | { app: ConnectApp | undefined; status: "loading" }
  | { request: OAuthConsentRequest; status: "ready" };

/**
 * Reads the authorization request from the URL and loads what the consent page shows.
 * A person without a session goes to the login of the authorization server first.
 */
function useOAuthConsentRequest(firstPartyIds: OAuthFirstPartyClientIds): OAuthConsentRequestState {
  const t = useOAuthConsentTranslations();
  const searchParams = useSearchParams();
  const runtimeConfig = useWebappRuntimeConfig();
  const [state, setState] = useState<OAuthConsentRequestState>(() => ({
    // The URL already says which app it is, so its logo does not have to wait for the request.
    app: resolveOAuthClientApp(
      searchParams.get("client_id") ?? "",
      firstPartyIds.chromeExtensionClientId,
    ),
    status: "loading",
  }));
  const isStartedRef = useRef<boolean>(false);

  const load = async () => {
    const search = searchParams.toString();
    const oauthQuery = buildSignedOAuthQuery(search);
    if (!oauthQuery) {
      setState({ status: "failed" });
      return;
    }

    try {
      const session = await createWebappAuthClient(runtimeConfig).getSession();
      const user = session.data?.user;
      if (!user) {
        // The state stays "loading" while the browser leaves the page.
        window.location.replace(buildOAuthLoginHref(window.location.search));
        return;
      }

      const request = resolveOAuthConsentRequestDetails(search);
      if (!request) {
        setState({ status: "failed" });
        return;
      }

      const client = await resolveOAuthClientDisplay({
        apiBaseUrl: runtimeConfig.apiBaseUrl,
        clientId: request.clientId,
        firstPartyIds,
        names: {
          chromeExtensionName: t("ChromeExtensionClientName"),
          unknownName: t("UnknownClientName"),
          webappName: t("WebappClientName"),
        },
        oauthQuery,
      });
      const scopes = splitScopes(request.scope);

      setState({
        request: {
          account: await resolveConsentAccount(runtimeConfig.apiBaseUrl, user),
          app: resolveOAuthClientApp(request.clientId, firstPartyIds.chromeExtensionClientId),
          client,
          isLoopback: redirectUriIsLoopback(request.redirectUri),
          isMcp: scopes.includes("mcp:read") || scopes.includes("mcp:write"),
          oauthQuery,
          scope: request.scope,
        },
        status: "ready",
      });
    } catch {
      // The page tells the person to start again. Exception text is not for them.
      setState({ status: "failed" });
    }
  };

  useEffect(() => {
    if (isStartedRef.current) {
      return;
    }

    isStartedRef.current = true;
    detachPromise(load());
    // biome-ignore lint/correctness/useExhaustiveDependencies: one load for each visit of the consent page
  }, [load]);

  return state;
}

export { type OAuthConsentRequest, type OAuthConsentRequestState, useOAuthConsentRequest };
