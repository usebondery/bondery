"use client";

import { BrandIcon } from "@bondery/branding";
import { AnthropicIcon } from "@bondery/branding/react";
import { CLAUDE_DIRECTORY_URL, docHref, geminiConnectorUrl } from "@bondery/helpers";
import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import {
  AnchorLink,
  ButtonLink,
  CodeBlock,
  CopyableInput,
  hrefAssert,
  ModalFooter,
  ModalScrollLayout,
} from "@bondery/mantine-next";
import type { McpConsentListItem } from "@bondery/schemas";
import type { TranslateFn } from "@bondery/translations";
import { Box, Button, Center, Group, Loader, Stack, Text } from "@mantine/core";
import { IconBraces, IconLink, IconSparkles } from "@tabler/icons-react";
import { type ReactNode, useState } from "react";
import { SearchableOptionSelect } from "@/components/shared/SearchableOptionSelect";
import { mcpAccessFromScopes } from "@/lib/auth/mcp-access";
import { mcpAccessOptions } from "@/lib/auth/mcp-access-options";
import { mcpClientFaviconUrl } from "@/lib/auth/mcp-client-icon";
import { ensureFreshIdentity } from "@/lib/auth/reconfirm";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useDateFormatter } from "@/lib/i18n/useDateFormatter";
import { useModalDismiss } from "@/lib/modals";
import { useMcpConsentsQuery, useRevokeMcpConsentMutation } from "@/lib/query/hooks/useMcpConsents";
import { openRevokeMcpConsentConfirm } from "../../settingsAuthActions";
import { SettingsCredentialCard } from "../cards/SettingsCredentialCard";
import {
  SETTINGS_CREDENTIAL_ICON_PX,
  SettingsCredentialIconImg,
} from "../cards/SettingsCredentialIconImg";

const TRAILING_SLASHES = /\/+$/u;

const PERMISSION_SELECT_WIDTH = 172;

interface McpModalProps {
  apiBaseUrl: string;
  modalId: string;
}

function mcpServerUrl(apiBaseUrl: string): string {
  return `${apiBaseUrl.replace(TRAILING_SLASHES, "")}/mcp`;
}

function mcpJsonConfig(url: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        bondery: {
          type: "http",
          url,
        },
      },
    },
    null,
    2,
  );
}

/** Host favicon. The raw logo host is outside the page image policy. */
function McpClientRowIcon({ clientId, logoUri }: { clientId: string; logoUri: string | null }) {
  const src = mcpClientFaviconUrl(clientId, logoUri);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!src || failedSrc === src) {
    return <IconSparkles size={SETTINGS_CREDENTIAL_ICON_PX} stroke={1.5} />;
  }

  return (
    <SettingsCredentialIconImg
      onError={() => {
        setFailedSrc(src);
      }}
      src={src}
    />
  );
}

function McpClientRegion({
  children,
  consents,
  error,
  isError,
  onRetry,
  t,
  tCommon,
}: {
  children: ReactNode;
  consents: McpConsentListItem[] | undefined;
  error: unknown;
  isError: boolean;
  onRetry: () => void;
  t: TranslateFn<"SettingsPage", "AiAssistants">;
  tCommon: TranslateFn<"common">;
}) {
  if (consents && consents.length > 0) {
    return <Stack gap="sm">{children}</Stack>;
  }

  if (consents) {
    return (
      <Text c="dimmed" size="sm">
        {t("EmptyTitle")}
      </Text>
    );
  }

  if (isError) {
    return (
      <Stack gap="xs">
        <Text size="sm">{getUserFacingError(error, tCommon)}</Text>
        <Button onClick={onRetry} size="xs" variant="light">
          {tCommon("actions.retry")}
        </Button>
      </Stack>
    );
  }

  return (
    <Center>
      <Loader aria-label={tCommon("a11y.loading")} />
    </Center>
  );
}

/** Assistants that open with Bondery filled in, so there is no URL to copy. */
function McpInstallLinks({
  mcpUrl,
  t,
}: {
  mcpUrl: string;
  t: TranslateFn<"SettingsPage", "AiAssistants">;
}) {
  return (
    <Stack gap="sm">
      <Text fw={500} size="sm">
        {t("InstallFromRegistriesTitle")}
      </Text>
      <Group>
        <ButtonLink
          href={hrefAssert(CLAUDE_DIRECTORY_URL)}
          leftSection={<AnthropicIcon size={16} />}
          rel="noopener noreferrer"
          target="_blank"
          variant="default"
        >
          {t("AddToClaudeButton")}
        </ButtonLink>
        <ButtonLink
          href={hrefAssert(geminiConnectorUrl(mcpUrl))}
          leftSection={<BrandIcon name="gemini" size={16} />}
          rel="noopener noreferrer"
          target="_blank"
          variant="default"
        >
          {t("AddToGeminiButton")}
        </ButtonLink>
      </Group>
    </Stack>
  );
}

export function McpModal({ apiBaseUrl, modalId }: McpModalProps) {
  const t = useSettingsPageTranslations("AiAssistants");
  const tCommon = useCommonTranslations();
  const formatter = useDateFormatter();
  const { closeModal } = useModalDismiss(modalId, false);
  const consentsQuery = useMcpConsentsQuery();
  const revokeMutation = useRevokeMcpConsentMutation();
  const url = mcpServerUrl(apiBaseUrl);
  const permissionOptions = mcpAccessOptions({
    fullDescription: t("PermissionFullDescription"),
    fullLabel: t("PermissionFullLabel"),
    readDescription: t("PermissionReadDescription"),
    readLabel: t("PermissionReadLabel"),
  });
  const consents = consentsQuery.data;
  const docsUrl = docHref("bondery.mcp");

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

  return (
    <ModalScrollLayout
      footer={<ModalFooter cancelLabel={tCommon("a11y.close")} mt={0} onCancel={closeModal} />}
    >
      <Stack gap="md">
        <Text c="dimmed" size="sm">
          {t("Description")}
        </Text>

        <McpInstallLinks mcpUrl={url} t={t} />

        <Stack gap="sm">
          <CopyableInput
            copiedLabel={t("CopiedButton")}
            copyLabel={t("CopyButton")}
            isMonospace
            label={t("McpUrlLabel")}
            leftSection={<IconLink size={16} />}
            value={url}
          />
          <CodeBlock
            code={mcpJsonConfig(url)}
            copiedLabel={t("CopiedButton")}
            copyLabel={t("CopyButton")}
            icon={<IconBraces size={14} />}
            label={t("McpJsonLabel")}
            language="json"
          />
          <AnchorLink href={hrefAssert(docsUrl)} size="sm" target="_blank">
            {t("LearnMoreMcpDocs")}
          </AnchorLink>
        </Stack>

        <Stack gap="sm">
          <Text fw={500} size="sm">
            {t("ClientsLabel")}
          </Text>
          <McpClientRegion
            consents={consents}
            error={consentsQuery.error}
            isError={consentsQuery.isError}
            onRetry={() => {
              detachPromise(consentsQuery.refetch());
            }}
            t={t}
            tCommon={tCommon}
          >
            {consents?.map((consent) => (
              <SettingsCredentialCard
                deleteAriaLabel={t("RevokeButton")}
                deleteTooltip={t("RevokeTooltip")}
                icon={<McpClientRowIcon clientId={consent.clientId} logoUri={consent.logoUri} />}
                key={consent.id}
                label={consent.clientName}
                lastUsedLabel={t("GrantedAt", {
                  time: formatter.formatDate(new Date(consent.createdAt), "medium"),
                })}
                onDelete={() => {
                  detachPromise(handleRevoke(consent));
                }}
                stackBelowSm
              >
                <Box style={{ flexShrink: 0 }} w={{ base: "100%", sm: PERMISSION_SELECT_WIDTH }}>
                  <SearchableOptionSelect
                    ariaLabel={t("PermissionField")}
                    disabled
                    options={permissionOptions}
                    value={mcpAccessFromScopes(consent.scopes)}
                  />
                </Box>
              </SettingsCredentialCard>
            ))}
          </McpClientRegion>
        </Stack>
      </Stack>
    </ModalScrollLayout>
  );
}
