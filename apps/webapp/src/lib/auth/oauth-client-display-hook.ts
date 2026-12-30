"use client";

import type { SignInArtApp } from "@bondery/branding/react";
import { detachPromise } from "@bondery/helpers/async";
import { useEffect, useState } from "react";
import { useOAuthConsentTranslations } from "@/lib/i18n/generated/hooks";
import { resolveOAuthClientApp } from "./oauth-client-app";
import {
  type OAuthFirstPartyClientIds,
  resolveFirstPartyOAuthClientName,
  resolveOAuthClientDisplay,
} from "./oauth-client-display";
import { resolveOAuthConsentRequestDetails } from "./oauth-consent-request";
import { buildSignedOAuthQuery } from "./signedOAuthQuery";

/** A name that arrives later is ignored, so that the title does not change under the reader. */
const MAX_NAME_WAIT_MS = 1500;

type UseOAuthConnectAppNameOptions = {
  apiBaseUrl: string;
  firstPartyIds: OAuthFirstPartyClientIds;
  isEnabled: boolean;
  search: string;
};

type OAuthConnectApp = {
  /** Known app, for its logo. */
  app: SignInArtApp | undefined;
  isPending: boolean;
  name: string | null;
};

/**
 * Name of the app that waits for this login, for the title of `/oauth/login`.
 * `name` is null when the request has no client or the client has no name.
 */
function useOAuthConnectAppName({
  apiBaseUrl,
  firstPartyIds,
  isEnabled,
  search,
}: UseOAuthConnectAppNameOptions): OAuthConnectApp {
  const t = useOAuthConsentTranslations();
  const chromeExtensionName = t("ChromeExtensionClientName");
  const unknownName = t("UnknownClientName");
  const webappName = t("WebappClientName");
  const { chromeExtensionClientId, webappClientId } = firstPartyIds;

  const clientId = isEnabled ? resolveOAuthConsentRequestDetails(search)?.clientId : undefined;
  const oauthQuery = buildSignedOAuthQuery(search);
  const firstPartyName = clientId
    ? resolveFirstPartyOAuthClientName(clientId, firstPartyIds, {
        chromeExtensionName,
        unknownName,
        webappName,
      })
    : null;
  const needsRequest = Boolean(clientId && oauthQuery && firstPartyName === null);
  const [result, setResult] = useState<{ name: string | null } | null>(null);

  useEffect(() => {
    if (!(needsRequest && clientId && oauthQuery)) {
      return;
    }

    let isSettled = false;
    const settle = (name: string | null) => {
      if (!isSettled) {
        isSettled = true;
        setResult({ name });
      }
    };
    const timeout = window.setTimeout(() => settle(null), MAX_NAME_WAIT_MS);
    detachPromise(
      resolveOAuthClientDisplay({
        apiBaseUrl,
        clientId,
        firstPartyIds: { chromeExtensionClientId, webappClientId },
        names: { chromeExtensionName, unknownName, webappName },
        oauthQuery,
      }).then((display) => settle(display.name === unknownName ? null : display.name)),
    );

    return () => {
      isSettled = true;
      window.clearTimeout(timeout);
    };
  }, [
    apiBaseUrl,
    chromeExtensionClientId,
    chromeExtensionName,
    clientId,
    needsRequest,
    oauthQuery,
    unknownName,
    webappClientId,
    webappName,
  ]);

  const app = clientId ? resolveOAuthClientApp(clientId) : undefined;
  if (!needsRequest) {
    return { app, isPending: false, name: firstPartyName };
  }
  return { app, isPending: result === null, name: result?.name ?? null };
}

export { useOAuthConnectAppName };
