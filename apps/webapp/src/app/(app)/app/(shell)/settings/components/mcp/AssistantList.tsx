"use client";

import { BrandIcon } from "@bondery/branding";
import { AnthropicIcon } from "@bondery/branding/react";
import type { McpConsentListItem } from "@bondery/schemas";
import { Box, Group, Text, UnstyledButton } from "@mantine/core";
import { IconCheck, IconChevronRight, IconSparkles } from "@tabler/icons-react";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import {
  ASSISTANT_IDS,
  ASSISTANT_NAMES,
  type AssistantId,
  resolveSetupMode,
  type SetupMode,
} from "@/lib/mcp/assistants";
import classes from "./AssistantSetup.module.css";

const LOGO_PX = 26;

const OPTION_KEYS = {
  anyApp: "OptionAnyApp",
  computer: "OptionComputer",
  desktopApp: "OptionDesktopApp",
  paste: "OptionPaste",
  plugin: "OptionPlugin",
  unreachable: "OptionUnreachable",
} as const satisfies Record<SetupMode, string>;

interface AssistantListProps {
  /** The assistant that the pane beside the list shows. Null on a phone. */
  active: AssistantId | null;
  connections: ReadonlyMap<AssistantId, McpConsentListItem>;
  isMobileOs: boolean;
  mcpUrl: string;
  onSelect: (assistant: AssistantId) => void;
}

function AssistantLogo({ assistant }: { assistant: AssistantId }) {
  if (assistant === "other") {
    return <IconSparkles size={LOGO_PX} stroke={1.5} />;
  }
  return assistant === "claude" ? (
    <AnthropicIcon size={LOGO_PX} />
  ) : (
    <BrandIcon name={assistant} size={LOGO_PX} />
  );
}

/** One row per assistant. The second line says what comes next, before the tap. */
export function AssistantList({
  active,
  connections,
  isMobileOs,
  mcpUrl,
  onSelect,
}: AssistantListProps) {
  const t = useSettingsPageTranslations("AiAssistants");
  const connected = (
    <Group c="green" gap={4} style={{ whiteSpace: "nowrap" }} wrap="nowrap">
      <IconCheck aria-hidden size={16} stroke={2.5} />
      <Text c="green" fw={500} size="xs">
        {t("ConnectedLabel")}
      </Text>
    </Group>
  );

  return (
    <ul className={classes["list"]}>
      {ASSISTANT_IDS.map((assistant) => (
        <li key={assistant}>
          <UnstyledButton
            aria-current={assistant === active ? "true" : undefined}
            className={classes["option"]}
            mod={{ active: assistant === active }}
            onClick={() => onSelect(assistant)}
          >
            <AssistantLogo assistant={assistant} />
            <div className={classes["optionText"]}>
              <Text fw={500} size="sm">
                {assistant === "other" ? t("OtherName") : ASSISTANT_NAMES[assistant]}
              </Text>
              <Text c="dimmed" size="xs">
                {t(OPTION_KEYS[resolveSetupMode(assistant, { isMobileOs, mcpUrl })])}
              </Text>
              {connections.has(assistant) ? (
                <Box hiddenFrom="sm" mt={4}>
                  {connected}
                </Box>
              ) : null}
            </div>
            {connections.has(assistant) ? <Box visibleFrom="sm">{connected}</Box> : null}
            <IconChevronRight aria-hidden className={classes["trailing"]} size={16} />
          </UnstyledButton>
        </li>
      ))}
    </ul>
  );
}
