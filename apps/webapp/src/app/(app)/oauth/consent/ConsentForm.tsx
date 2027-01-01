"use client";

import { Alert, Box, Stack, Text } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { useState } from "react";
import { AccountCard } from "@/components/auth/AccountCard";
import { LoginHeading } from "@/components/auth/LoginHeading";
import { AccessLevelChoice } from "@/components/shared/AccessLevelChoice";
import type { McpAccessLevel } from "@/lib/auth/mcp-access";
import { splitScopes } from "@/lib/auth/oauth-consent-submit";
import { useOAuthConsentTranslations } from "@/lib/i18n/generated/hooks";
import { ConsentDecision } from "./ConsentDecision";
import { RequestedScopes } from "./RequestedScopes";
import type { ConsentDecisionValue } from "./useConsentDecision";
import type { OAuthConsentRequest } from "./useOAuthConsentRequest";

type ConsentFormProps = {
  onDecide: (decision: ConsentDecisionValue, permission: McpAccessLevel) => void;
  request: OAuthConsentRequest;
  /** The answer that is on its way to the server. */
  submitting: ConsentDecisionValue | null;
};

/** What the client asks for, and the answer of the person. */
export function ConsentForm({ onDecide, request, submitting }: ConsentFormProps) {
  const t = useOAuthConsentTranslations();
  const [permission, setPermission] = useState<McpAccessLevel>("read");
  const { hostname, name } = request.client;
  const scopes = splitScopes(request.scope);

  return (
    // The form fills the sheet, so the decision can sit at the bottom on a phone.
    <Stack flex={1} gap="md">
      {/* The client chooses its name, so a long word must wrap inside the card. */}
      <Box style={{ overflowWrap: "anywhere" }}>
        <LoginHeading title={t("ConnectTitle", { app: name })}>
          {t("AccountText", { app: name })}
          {hostname ? (
            <Text component="span" display="block" size="sm">
              {hostname}
            </Text>
          ) : null}
        </LoginHeading>
      </Box>

      {/* The person must be able to tell which account they connect. */}
      <AccountCard {...request.account} />

      {request.isLoopback ? (
        <Alert color="yellow" icon={<IconAlertTriangle size={16} />} variant="light">
          {t("LoopbackWarning")}
        </Alert>
      ) : null}

      {request.isMcp ? (
        <AccessLevelChoice<McpAccessLevel>
          isLabelHidden
          label={t("PermissionLabel")}
          onChange={setPermission}
          options={[
            {
              description: t("PermissionReadDescription"),
              isDisabled: submitting !== null,
              label: t("PermissionReadLabel"),
              value: "read",
            },
            {
              description: t("PermissionFullDescription"),
              isDisabled: submitting !== null || !scopes.includes("mcp:write"),
              label: t("PermissionFullLabel"),
              value: "full",
            },
          ]}
          testIdPrefix="oauth-consent-access"
          value={permission}
        />
      ) : (
        <RequestedScopes scopes={scopes} />
      )}

      <ConsentDecision
        onDecide={(decision) => onDecide(decision, permission)}
        submitting={submitting}
      />
    </Stack>
  );
}
