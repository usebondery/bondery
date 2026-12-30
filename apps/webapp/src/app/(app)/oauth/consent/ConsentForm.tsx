"use client";

import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate } from "@bondery/mantine-next";
import { Alert, Box, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconAlertTriangle } from "@tabler/icons-react";
import { useState } from "react";
import { BOLD_EMAIL_TAG } from "@/components/auth/boldEmailTag";
import { LoginHeading } from "@/components/auth/LoginHeading";
import type { McpAccessLevel } from "@/lib/auth/mcp-access";
import { splitScopes, submitOAuthConsent } from "@/lib/auth/oauth-consent-submit";
import { useOAuthConsentTranslations } from "@/lib/i18n/generated/hooks";
import { TypedTrans } from "@/lib/i18n/TypedTrans";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";
import { ConsentDecision, type ConsentDecisionValue } from "./ConsentDecision";
import { McpAccessChoice } from "./McpAccessChoice";
import { RequestedScopes } from "./RequestedScopes";
import type { OAuthConsentRequest } from "./useOAuthConsentRequest";

/** What the client asks for, and the answer of the person. */
export function ConsentForm({ request }: { request: OAuthConsentRequest }) {
  const t = useOAuthConsentTranslations();
  const { apiBaseUrl } = useWebappRuntimeConfig();
  const [permission, setPermission] = useState<McpAccessLevel>("read");
  const [submitting, setSubmitting] = useState<ConsentDecisionValue | null>(null);
  const { hostname, name } = request.client;
  const scopes = splitScopes(request.scope);

  const decide = async (decision: ConsentDecisionValue) => {
    setSubmitting(decision);
    try {
      window.location.href = await submitOAuthConsent({
        accept: decision === "approve",
        apiBaseUrl,
        isMcp: request.isMcp,
        oauthQuery: request.oauthQuery,
        permission,
        requestedScope: request.scope,
      });
    } catch {
      // After a success the buttons stay busy while the browser leaves the page.
      setSubmitting(null);
      notifications.show(
        errorNotificationTemplate({
          description: t("UnexpectedError"),
          title: t("ErrorTitle"),
        }),
      );
    }
  };

  return (
    // The form fills the sheet, so the decision can sit at the bottom on a phone.
    <Stack flex={1} gap="md">
      {/* The client chooses its name, so a long word must wrap inside the card. */}
      <Box style={{ overflowWrap: "anywhere" }}>
        <LoginHeading title={t("ConnectTitle", { app: name })}>
          <TypedTrans
            components={BOLD_EMAIL_TAG}
            i18nKey="AccountText"
            t={t}
            values={{ app: name, email: request.accountEmail }}
          />
          {hostname ? (
            <Text component="span" display="block" size="sm">
              {hostname}
            </Text>
          ) : null}
        </LoginHeading>
      </Box>

      {request.isLoopback ? (
        <Alert color="yellow" icon={<IconAlertTriangle size={16} />} variant="light">
          {t("LoopbackWarning")}
        </Alert>
      ) : null}

      {request.isMcp ? (
        <McpAccessChoice
          canOfferWrite={scopes.includes("mcp:write")}
          isDisabled={submitting !== null}
          onChange={setPermission}
          value={permission}
        />
      ) : (
        <RequestedScopes scopes={scopes} />
      )}

      <ConsentDecision
        onDecide={(decision) => detachPromise(decide(decision))}
        submitting={submitting}
      />
    </Stack>
  );
}
