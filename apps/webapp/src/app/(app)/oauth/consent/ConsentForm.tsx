"use client";

import { Alert, Box, Stack, Text } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { useState } from "react";
import { BOLD_EMAIL_TAG } from "@/components/auth/boldEmailTag";
import { LoginHeading } from "@/components/auth/LoginHeading";
import type { McpAccessLevel } from "@/lib/auth/mcp-access";
import { splitScopes } from "@/lib/auth/oauth-consent-submit";
import { useOAuthConsentTranslations } from "@/lib/i18n/generated/hooks";
import { TypedTrans } from "@/lib/i18n/TypedTrans";
import { ConsentDecision } from "./ConsentDecision";
import { McpAccessChoice } from "./McpAccessChoice";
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
        onDecide={(decision) => onDecide(decision, permission)}
        submitting={submitting}
      />
    </Stack>
  );
}
