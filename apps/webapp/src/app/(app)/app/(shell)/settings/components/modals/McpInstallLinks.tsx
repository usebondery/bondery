"use client";

import { BrandIcon, type BrandIconName } from "@bondery/branding";
import { AnthropicIcon } from "@bondery/branding/react";
import {
  CHATGPT_PLUGINS_URL,
  CLAUDE_DIRECTORY_URL,
  GROK_CONNECTORS_URL,
  geminiConnectorUrl,
  hermesInstallUrl,
} from "@bondery/helpers";
import { detachPromise } from "@bondery/helpers/async";
import {
  ButtonLink,
  errorNotificationTemplate,
  hrefAssert,
  successNotificationTemplate,
} from "@bondery/mantine-next";
import type { TranslateFn } from "@bondery/translations";
import { Button, Group, Stack, Text, Tooltip } from "@mantine/core";
import { useOs } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";

const ICON_PX = 18;

interface McpInstallLinksProps {
  mcpUrl: string;
  t: TranslateFn<"SettingsPage", "AiAssistants">;
}

/**
 * Opens an assistant that has no link to fill in its form, and copies the MCP URL to paste there.
 */
function CopyAndOpenLink({
  client,
  href,
  icon,
  label,
  mcpUrl,
  t,
}: McpInstallLinksProps & { client: string; href: string; icon: BrandIconName; label: string }) {
  const copyMcpUrl = async () => {
    try {
      await navigator.clipboard.writeText(mcpUrl);
      notifications.show(
        successNotificationTemplate({
          description: t("UrlCopiedDescription", { client }),
          title: t("UrlCopiedTitle"),
        }),
      );
    } catch {
      notifications.show(
        errorNotificationTemplate({
          description: t("UrlCopyFailedDescription"),
          title: t("UrlCopyFailedTitle"),
        }),
      );
    }
  };

  return (
    <ButtonLink
      href={hrefAssert(href)}
      leftSection={<BrandIcon name={icon} size={ICON_PX} />}
      onClick={() => {
        detachPromise(copyMcpUrl());
      }}
      rel="noopener noreferrer"
      target="_blank"
      variant="default"
    >
      {label}
    </ButtonLink>
  );
}

/**
 * Opens the Hermes desktop app. Phones and tablets have no such app, so there the button is off and
 * its tooltip says what to do. It uses `data-disabled`, not `disabled`, so that a tap or a screen
 * reader can still reach the tooltip.
 */
function HermesLink({ mcpUrl, t }: McpInstallLinksProps) {
  const os = useOs();
  const icon = <BrandIcon name="hermes" size={ICON_PX} />;

  if (os === "ios" || os === "android") {
    return (
      <Tooltip events={{ focus: true, hover: true, touch: true }} label={t("HermesMobileTooltip")}>
        <Button aria-disabled data-disabled leftSection={icon} variant="default">
          {t("AddToHermesButton")}
        </Button>
      </Tooltip>
    );
  }

  return (
    <Tooltip label={t("HermesTooltip")}>
      {/* The span takes the tooltip ref. No new tab: the link opens an app, not a page. */}
      <span>
        <ButtonLink
          href={hrefAssert(hermesInstallUrl(mcpUrl))}
          leftSection={icon}
          variant="default"
        >
          {t("AddToHermesButton")}
        </ButtonLink>
      </span>
    </Tooltip>
  );
}

/**
 * One button per assistant. Claude, Gemini and Hermes open with Bondery filled in. ChatGPT and Grok
 * cannot, so their buttons copy the MCP URL first.
 */
export function McpInstallLinks({ mcpUrl, t }: McpInstallLinksProps) {
  return (
    <Stack gap="sm">
      <Text fw={500} size="sm">
        {t("AssistantLinksTitle")}
      </Text>
      <Group gap="sm">
        <ButtonLink
          href={hrefAssert(CLAUDE_DIRECTORY_URL)}
          leftSection={<AnthropicIcon size={ICON_PX} />}
          rel="noopener noreferrer"
          target="_blank"
          variant="default"
        >
          {t("AddToClaudeButton")}
        </ButtonLink>
        <CopyAndOpenLink
          client="ChatGPT"
          href={CHATGPT_PLUGINS_URL}
          icon="chatgpt"
          label={t("AddToChatGptButton")}
          mcpUrl={mcpUrl}
          t={t}
        />
        <ButtonLink
          href={hrefAssert(geminiConnectorUrl(mcpUrl))}
          leftSection={<BrandIcon name="gemini" size={ICON_PX} />}
          rel="noopener noreferrer"
          target="_blank"
          variant="default"
        >
          {t("AddToGeminiButton")}
        </ButtonLink>
        <CopyAndOpenLink
          client="Grok"
          href={GROK_CONNECTORS_URL}
          icon="grok"
          label={t("AddToGrokButton")}
          mcpUrl={mcpUrl}
          t={t}
        />
        <HermesLink mcpUrl={mcpUrl} t={t} />
      </Group>
    </Stack>
  );
}
