"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import type { McpConsentListItem } from "@bondery/schemas";
import { Button, Group, Skeleton, Text } from "@mantine/core";
import { IconPlugConnectedX, IconPlus, IconSparkles } from "@tabler/icons-react";
import { useState } from "react";
import { mcpAccessFromScopes } from "@/lib/auth/mcp-access";
import { mcpClientFaviconUrl } from "@/lib/auth/mcp-client-icon";
import { ensureFreshIdentity } from "@/lib/auth/reconfirm";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useDateFormatter } from "@/lib/i18n/useDateFormatter";
import { SETTINGS_AI_ASSISTANTS_ID } from "@/lib/navigation/settingsSections";
import { useMcpConsentsQuery, useRevokeMcpConsentMutation } from "@/lib/query/hooks/useMcpConsents";
import { openRevokeMcpConsentConfirm } from "../../settingsAuthActions";
import { AccessBadge } from "../layout/AccessBadge";
import { ConnectionRow } from "../layout/ConnectionRow";
import { SettingsBlock, SettingsGroup } from "../layout/SettingsGroup";
import { openMcpModal } from "../modals/openMcpModal";
import { CONNECTION_ICON_PX, ConnectionIconImg, ROW_ACTION_ICON_SIZE } from "./ConnectionIconImg";

/** Host favicon. The raw logo host is outside the page image policy. */
function AssistantIcon({ clientId, logoUri }: { clientId: string; logoUri: string | null }) {
  const src = mcpClientFaviconUrl(clientId, logoUri);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!src || failedSrc === src) {
    return <IconSparkles size={CONNECTION_ICON_PX} stroke={1.5} />;
  }

  return (
    <ConnectionIconImg
      onError={() => {
        setFailedSrc(src);
      }}
      src={src}
    />
  );
}

/** Assistants that may use Bondery over MCP. The Add button opens the setup dialog. */
export function AiAssistantsBlock({ apiBaseUrl }: { apiBaseUrl: string }) {
  const t = useSettingsPageTranslations("AiAssistants");
  const tCommon = useCommonTranslations();
  const formatter = useDateFormatter();
  const { data: consents, error, isError, refetch } = useMcpConsentsQuery();
  const revokeMutation = useRevokeMcpConsentMutation();

  const handleRevoke = async (consent: McpConsentListItem) => {
    const stepped = await ensureFreshIdentity({
      purpose: "revoke_mcp_consent",
      targetId: consent.id,
    });
    if (stepped !== "fresh") {
      return;
    }
    openRevokeMcpConsentConfirm({
      clientName: consent.clientName,
      id: consent.id,
      revokeConsent: (id, stepUpToken) => revokeMutation.mutateAsync({ id, stepUpToken }),
      t,
      tCommon,
    });
  };

  const renderRows = () => {
    if (consents && consents.length > 0) {
      return consents.map((consent) => {
        const access = mcpAccessFromScopes(consent.scopes);
        return (
          <ConnectionRow
            actions={[
              {
                color: "red",
                icon: <IconPlugConnectedX size={ROW_ACTION_ICON_SIZE} />,
                key: "revoke",
                label: t("RevokeTooltip"),
                onClick: () => detachPromise(handleRevoke(consent)),
              },
            ]}
            badge={
              <AccessBadge
                access={access}
                label={t(access === "full" ? "PermissionFullLabel" : "PermissionReadLabel")}
              />
            }
            detail={t("GrantedAt", {
              time: formatter.formatDate(new Date(consent.createdAt), "medium"),
            })}
            icon={<AssistantIcon clientId={consent.clientId} logoUri={consent.logoUri} />}
            key={consent.id}
            name={consent.clientName}
          />
        );
      });
    }
    if (consents) {
      return (
        <SettingsBlock>
          <Text c="dimmed" size="sm">
            {t("EmptyTitle")}
          </Text>
        </SettingsBlock>
      );
    }
    if (isError) {
      return (
        <SettingsBlock>
          <Group gap="sm" justify="space-between">
            <Text size="sm">{getUserFacingError(error, tCommon)}</Text>
            <Button onClick={() => detachPromise(refetch())} size="xs" variant="light">
              {tCommon("actions.retry")}
            </Button>
          </Group>
        </SettingsBlock>
      );
    }
    return (
      <SettingsBlock>
        <Skeleton height={36} radius="md" />
      </SettingsBlock>
    );
  };

  return (
    <SettingsGroup
      action={
        <Button
          leftSection={<IconPlus size={16} />}
          onClick={() => openMcpModal({ apiBaseUrl })}
          size="sm"
          variant="outline"
        >
          {t("AddAssistantButton")}
        </Button>
      }
      description={t("SectionDescription")}
      id={SETTINGS_AI_ASSISTANTS_ID}
      title={t("Title")}
    >
      {renderRows()}
    </SettingsGroup>
  );
}
