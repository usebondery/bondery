"use client";

import { detachPromise } from "@bondery/helpers/async";
import type { FirstPartyOAuthClients } from "@bondery/helpers/env/oauth-client-ids";
import { BETTER_AUTH_BASE_PATH } from "@bondery/helpers/globals/paths";
import { errorNotificationTemplate } from "@bondery/mantine-next";
import { Alert, Button, Group, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconAlertTriangle, IconCheck, IconDeviceDesktop, IconX } from "@tabler/icons-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LoginBrandShell } from "@/components/auth/LoginBrandShell";
import {
  SearchableOptionSelect,
  type SearchableOptionSelectOption,
} from "@/components/shared/SearchableOptionSelect";
import { createWebappAuthClient } from "@/lib/auth/client";
import { buildOAuthLoginHref } from "@/lib/auth/magic-link-urls";
import type { McpAccessLevel } from "@/lib/auth/mcp-access";
import { mcpAccessOptions } from "@/lib/auth/mcp-access-options";
import {
  isFirstPartyOAuthClient,
  oauthConsentPageHost,
  readOAuthPublicClientName,
  resolveFirstPartyConsentClientName,
  resolveThirdPartyConsentClientDisplay,
  showsOAuthConsentLoopbackWarning,
} from "@/lib/auth/oauth-consent-client";
import { resolveOAuthConsentRequestDetails } from "@/lib/auth/oauth-consent-request";
import { buildSignedOAuthQuery } from "@/lib/auth/signedOAuthQuery";
import { useOAuthConsentTranslations } from "@/lib/i18n/generated/hooks";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";

const TRAILING_SLASHES = /\/+$/u;

type OAuthConsentRedirectPayload = {
  redirect_to?: string;
  redirect_uri?: string;
  url?: string;
};

type OAuthConsentSubmitBody = {
  accept: boolean;
  oauth_query: string;
  scope?: string;
};

function getRedirectUri(data: unknown): string | null {
  if (!data || typeof data !== "object") {
    return null;
  }

  const candidate = data as OAuthConsentRedirectPayload;
  return candidate.redirect_uri ?? candidate.redirect_to ?? candidate.url ?? null;
}

function splitScopes(scope: string): string[] {
  return scope.split(" ").filter(Boolean);
}

function grantedMcpScope(requested: string[], permission: McpAccessLevel): string {
  const keep = new Set(["openid", "profile", "email", "offline_access", "mcp:read"]);
  if (permission === "full") {
    keep.add("mcp:write");
  }
  return requested.filter((scope) => keep.has(scope)).join(" ");
}

async function fetchOAuthPublicClientName(
  apiBaseUrl: string,
  clientId: string,
  oauthQuery: string,
): Promise<string | null> {
  try {
    const prelogin = await fetch(
      `${apiBaseUrl}${BETTER_AUTH_BASE_PATH}/oauth2/public-client-prelogin`,
      {
        body: JSON.stringify({ client_id: clientId, oauth_query: oauthQuery }),
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        method: "POST",
      },
    );
    if (prelogin.ok) {
      return readOAuthPublicClientName(await prelogin.json());
    }
  } catch {
    // Session GET is the fallback when prelogin is unavailable.
  }

  try {
    const publicClient = await fetch(
      `${apiBaseUrl}${BETTER_AUTH_BASE_PATH}/oauth2/public-client?client_id=${encodeURIComponent(clientId)}`,
      { credentials: "include" },
    );
    if (publicClient.ok) {
      return readOAuthPublicClientName(await publicClient.json());
    }
  } catch {
    return null;
  }

  return null;
}

type OAuthConsentClientProps = {
  firstPartyClients: FirstPartyOAuthClients;
};

/**
 * OAuth 2.1 consent page for the API authorization server (Better Auth).
 *
 * The AS redirects here with a signed `oauth_query` continuation on the URL.
 */
export function OAuthConsentClient({ firstPartyClients }: OAuthConsentClientProps) {
  const t = useOAuthConsentTranslations();
  const searchParams = useSearchParams();
  const runtimeConfig = useWebappRuntimeConfig();
  const { websiteUrl } = runtimeConfig;
  const authClient = createWebappAuthClient(runtimeConfig);
  const apiBaseUrl = runtimeConfig.apiBaseUrl.replace(TRAILING_SLASHES, "");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authDetails, setAuthDetails] = useState<{
    client: { hostname?: string; name: string };
    isBridge: boolean;
    isLoopback: boolean;
    isMcp: boolean;
    pageHost: string;
    redirect_uri: string;
    scope: string;
  } | null>(null);
  const [permission, setPermission] = useState<McpAccessLevel>("read");
  const handledRef = useRef<boolean>(false);
  const redirectingRef = useRef<boolean>(false);
  const markRedirecting = () => {
    redirectingRef.current = true;
  };

  const oauthQuery = buildSignedOAuthQuery(searchParams.toString()) ?? "";
  const requestedScopes = authDetails ? splitScopes(authDetails.scope) : [];
  const canOfferWrite = requestedScopes.includes("mcp:write");
  const permissionOptions: SearchableOptionSelectOption[] = [];
  for (const option of mcpAccessOptions({
    fullDescription: t("PermissionFullDescription"),
    fullLabel: t("PermissionFullLabel"),
    readDescription: t("PermissionReadDescription"),
    readLabel: t("PermissionReadLabel"),
  })) {
    permissionOptions.push(
      option.value === "full" && !canOfferWrite ? { ...option, disabled: true } : option,
    );
  }

  const fetchDetails = async () => {
    if (!oauthQuery) {
      setError(t("MissingAuthorizationId"));
      setLoading(false);
      return;
    }

    if (handledRef.current || redirectingRef.current) {
      return;
    }

    handledRef.current = true;

    try {
      const session = await authClient.getSession();
      if (!session.data?.user) {
        markRedirecting();
        window.location.replace(buildOAuthLoginHref(window.location.search));
        return;
      }

      const request = resolveOAuthConsentRequestDetails(searchParams.toString());
      if (!request) {
        setError(t("InvalidRequest"));
        setLoading(false);
        return;
      }

      const requestScopes = splitScopes(request.scope);
      const isMcp = requestScopes.includes("mcp:read") || requestScopes.includes("mcp:write");
      const isBridge = request.clientId === firstPartyClients.bridge;
      const isLoopback = showsOAuthConsentLoopbackWarning(
        request.clientId,
        firstPartyClients,
        request.redirectUri,
      );
      const pageHost = isBridge ? oauthConsentPageHost(window.location.origin) : "";

      if (isFirstPartyOAuthClient(request.clientId, firstPartyClients)) {
        setAuthDetails({
          client: {
            name: resolveFirstPartyConsentClientName(request.clientId, {
              ...firstPartyClients,
              bridgeName: t("BridgeClientName"),
              chromeExtensionName: t("ChromeExtensionClientName"),
              unknownName: t("UnknownClientName"),
              webappName: t("WebappClientName"),
            }),
          },
          isBridge,
          isLoopback,
          isMcp,
          pageHost,
          redirect_uri: request.redirectUri,
          scope: request.scope,
        });
        return;
      }

      let fetchedName: string | null;
      try {
        fetchedName = await fetchOAuthPublicClientName(apiBaseUrl, request.clientId, oauthQuery);
      } catch {
        fetchedName = null;
      }

      setAuthDetails({
        client: resolveThirdPartyConsentClientDisplay(
          request.clientId,
          fetchedName,
          t("UnknownClientName"),
        ),
        isBridge: false,
        isLoopback,
        isMcp,
        pageHost: "",
        redirect_uri: request.redirectUri,
        scope: request.scope,
      });
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : t("UnexpectedError"));
    } finally {
      if (!redirectingRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    // biome-ignore lint/nursery/useReactCompiler: one-time consent bootstrap on mount
    detachPromise(fetchDetails());
    // biome-ignore lint/correctness/useExhaustiveDependencies: run once on mount for OAuth consent bootstrap
  }, [fetchDetails]);

  async function submitConsent(accept: boolean) {
    if (!oauthQuery || !authDetails) {
      return;
    }

    setSubmitting(true);
    try {
      const requested = splitScopes(authDetails.scope);
      const body: OAuthConsentSubmitBody = {
        accept,
        oauth_query: oauthQuery,
      };
      if (accept && authDetails.isMcp) {
        body.scope = grantedMcpScope(requested, permission);
      }

      const response = await fetch(`${apiBaseUrl}${BETTER_AUTH_BASE_PATH}/oauth2/consent`, {
        body: JSON.stringify(body),
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(payload?.message ?? t("ErrorTitle"));
      }

      const data = await response.json();
      const redirectUrl = getRedirectUri(data);
      if (redirectUrl) {
        markRedirecting();
        window.location.href = redirectUrl;
      }
    } catch (error_) {
      notifications.show(
        errorNotificationTemplate({
          description: error_ instanceof Error ? error_.message : t("UnexpectedError"),
          title: t("ErrorTitle"),
        }),
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <LoginBrandShell leftContent="userKey" loading websiteUrl={websiteUrl}>
        {null}
      </LoginBrandShell>
    );
  }

  if (error || !authDetails) {
    return (
      <LoginBrandShell leftContent="userKey" websiteUrl={websiteUrl}>
        <Stack align="center" gap="md">
          <ThemeIcon color="red" radius="xl" size={48} variant="light">
            <IconX size={24} />
          </ThemeIcon>
          <Text fw={600} size="lg">
            {t("ErrorTitle")}
          </Text>
          <Text c="dimmed" size="sm" ta="center">
            {error ?? t("InvalidRequest")}
          </Text>
        </Stack>
      </LoginBrandShell>
    );
  }

  const scopes = requestedScopes;
  const { hostname, name: displayName } = authDetails.client;

  const resolveValue = () => {
    if (authDetails.isMcp) {
      return (
        <SearchableOptionSelect
          disabled={submitting}
          label={t("PermissionLabel")}
          onChange={(value) => setPermission(value === "full" ? "full" : "read")}
          options={permissionOptions}
          value={permission}
        />
      );
    }
    if (scopes.length > 0) {
      return (
        <Stack gap="xs">
          <Text fw={500} size="sm">
            {t("RequestedPermissions")}
          </Text>
          {scopes.map((scope) => (
            <Group gap="sm" key={scope} wrap="nowrap">
              <ThemeIcon color="branding-primary" radius="xl" size={20} variant="light">
                <IconCheck size={12} />
              </ThemeIcon>
              <Text size="sm">{t(`Scopes.${scope}`, { defaultValue: scope })}</Text>
            </Group>
          ))}
        </Stack>
      );
    }
    return null;
  };
  return (
    <LoginBrandShell leftContent="userKey" websiteUrl={websiteUrl}>
      <Stack gap="lg">
        <Stack gap={6}>
          <Group gap="sm" wrap="nowrap">
            {authDetails.isBridge ? (
              <ThemeIcon color="branding-primary" radius="md" size={40} variant="light">
                <IconDeviceDesktop size={22} />
              </ThemeIcon>
            ) : null}
            <Title fw={700} fz="h2" lh={1.15} order={2}>
              {authDetails.isBridge ? t("BridgeTitle") : t("Title")}
            </Title>
          </Group>
          <Text c="dimmed" size="md">
            {authDetails.isBridge
              ? t("BridgeDescription", { host: authDetails.pageHost })
              : t("Description", { clientName: displayName })}
          </Text>
          {hostname && !authDetails.isBridge ? (
            <Text c="dimmed" size="sm">
              {hostname}
            </Text>
          ) : null}
        </Stack>

        {authDetails.isLoopback ? (
          <Alert color="yellow" icon={<IconAlertTriangle size={16} />} variant="light">
            {t("LoopbackWarning")}
          </Alert>
        ) : null}

        {resolveValue()}

        {authDetails.isBridge ? (
          <Text c="dimmed" size="sm">
            {t("BridgeSignOutHint")}
          </Text>
        ) : null}

        <Group grow>
          <Button
            data-testid="oauth-consent-deny"
            disabled={submitting}
            leftSection={<IconX size={18} />}
            loading={submitting}
            onClick={() => submitConsent(false)}
            variant="default"
          >
            {t("Deny")}
          </Button>
          <Button
            color="branding-primary"
            data-testid="oauth-consent-approve"
            disabled={submitting}
            leftSection={<IconCheck size={18} />}
            loading={submitting}
            onClick={() => submitConsent(true)}
          >
            {t("Approve")}
          </Button>
        </Group>
      </Stack>
    </LoginBrandShell>
  );
}
