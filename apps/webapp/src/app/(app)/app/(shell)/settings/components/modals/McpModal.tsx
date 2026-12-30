"use client";

import { docHref } from "@bondery/helpers";
import {
  AnchorLink,
  CodeBlock,
  CopyableInput,
  hrefAssert,
  ModalFooter,
  ModalScrollLayout,
} from "@bondery/mantine-next";
import { Stack, Text } from "@mantine/core";
import { IconBraces, IconLink } from "@tabler/icons-react";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useModalDismiss } from "@/lib/modals";
import { McpInstallLinks } from "./McpInstallLinks";

const TRAILING_SLASHES = /\/+$/u;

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

export function McpModal({ apiBaseUrl, modalId }: McpModalProps) {
  const t = useSettingsPageTranslations("AiAssistants");
  const tCommon = useCommonTranslations();
  const { closeModal } = useModalDismiss(modalId, false);
  const url = mcpServerUrl(apiBaseUrl);
  const docsUrl = docHref("bondery.mcp");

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
            copyFailedLabel={tCommon("feedback.couldNotCopy")}
            copyLabel={t("CopyButton")}
            isMonospace
            label={t("McpUrlLabel")}
            leftSection={<IconLink size={16} />}
            value={url}
          />
          <CodeBlock
            code={mcpJsonConfig(url)}
            copiedLabel={t("CopiedButton")}
            copyFailedLabel={tCommon("feedback.couldNotCopy")}
            copyLabel={t("CopyButton")}
            icon={<IconBraces size={14} />}
            label={t("McpJsonLabel")}
            language="json"
          />
          <AnchorLink href={hrefAssert(docsUrl)} size="sm" target="_blank">
            {t("LearnMoreMcpDocs")}
          </AnchorLink>
        </Stack>
      </Stack>
    </ModalScrollLayout>
  );
}
