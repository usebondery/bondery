"use client";

import { docHref } from "@bondery/helpers";
import {
  AnchorLink,
  CopyableInput,
  hrefAssert,
  type NumberedStep,
  NumberedSteps,
} from "@bondery/mantine-next";
import { Text } from "@mantine/core";
import { IconLink, IconQuestionMark } from "@tabler/icons-react";
import type { ComponentProps } from "react";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { TypedTrans } from "@/lib/i18n/TypedTrans";
import { ASSISTANT_NAMES, type AssistantId, type StepsMode } from "@/lib/mcp/assistants";

/** Menu names of the other apps. They stay as the app shows them, so a person can find them. */
const MENU = {
  chatGptAdd: "Add custom MCP server",
  claudeCustom: "Connectors → Add → Add custom connector",
  connect: "Connect",
  connectors: "Connectors",
  grokCustom: "New Connector → Custom",
  mcpServers: "MCP servers",
} as const;

type RichTextProps = Pick<
  ComponentProps<typeof TypedTrans<"SettingsPage", "AiAssistants", RichKey>>,
  "i18nKey" | "values"
>;
type RichKey =
  | "ReasonConnect"
  | "ReasonOAuth"
  | "StepChatGpt"
  | "StepClaudeConnect"
  | "StepConnectAndApprove"
  | "StepOther"
  | "StepPaste";

/** A sentence with the menu names of the other app in bold. */
function RichText({ i18nKey, values }: RichTextProps) {
  const t = useSettingsPageTranslations("AiAssistants");

  return (
    <Text size="sm">
      <TypedTrans components={{ b: <b /> }} i18nKey={i18nKey} t={t} values={values} />
    </Text>
  );
}

/** The MCP URL or the setup link, with its copy button. */
function LinkField({ label, value }: { label: string; value: string }) {
  const t = useSettingsPageTranslations("AiAssistants");
  const tCommon = useCommonTranslations();

  return (
    <CopyableInput
      copiedLabel={t("CopiedButton")}
      copyFailedLabel={tCommon("feedback.couldNotCopy")}
      copyLabel={t("CopyButton")}
      isMonospace
      label={label}
      leftSection={<IconLink size={16} />}
      value={value}
    />
  );
}

function DocsStep() {
  const tCardDav = useSettingsPageTranslations("CardDav");

  return (
    <Text size="sm">
      {tCardDav("MoreQuestions")}{" "}
      <AnchorLink href={hrefAssert(docHref("bondery.mcp"))} inherit target="_blank">
        {tCardDav("LearnMoreTab")}
      </AnchorLink>
    </Text>
  );
}

/** Where to paste the link in this assistant. */
function PasteStep({ assistant }: { assistant: AssistantId }) {
  if (assistant === "other") {
    const { connectors, mcpServers } = MENU;
    return <RichText i18nKey="StepOther" values={{ first: connectors, second: mcpServers }} />;
  }
  if (assistant === "chatgpt") {
    return <RichText i18nKey="StepChatGpt" values={{ button: MENU.chatGptAdd }} />;
  }
  const path = assistant === "claude" ? MENU.claudeCustom : MENU.grokCustom;
  return <RichText i18nKey="StepPaste" values={{ name: ASSISTANT_NAMES[assistant], path }} />;
}

interface AssistantStepsProps {
  assistant: AssistantId;
  mcpUrl: string;
  mode: StepsMode;
}

/** What to do in the assistant, and the way to the docs as the last step. */
function AssistantSteps({ assistant, mcpUrl, mode }: AssistantStepsProps) {
  const t = useSettingsPageTranslations("AiAssistants");
  const copy: NumberedStep = {
    content: <LinkField label={t("LinkLabel")} value={mcpUrl} />,
    id: "copy",
  };
  const approve: NumberedStep = {
    content:
      assistant === "other"
        ? t("StepApproveOther")
        : t("StepApprove", { name: ASSISTANT_NAMES[assistant] }),
    id: "approve",
  };

  const paste: NumberedStep = { content: <PasteStep assistant={assistant} />, id: "paste" };

  const stepsOfMode = (): NumberedStep[] => {
    switch (mode) {
      case "plugin":
        return [
          { content: t("StepClaudeInstall"), id: "install" },
          {
            content: (
              <RichText
                i18nKey="StepClaudeConnect"
                values={{ button: MENU.connect, menu: MENU.connectors }}
              />
            ),
            id: "connect",
          },
          approve,
        ];
      case "desktopApp":
        return [{ content: t("StepHermes"), id: "confirm" }, approve];
      case "anyApp":
        return [copy, paste, approve];
      case "paste":
        return assistant === "claude"
          ? [
              copy,
              paste,
              {
                content: (
                  <RichText i18nKey="StepConnectAndApprove" values={{ button: MENU.connect }} />
                ),
                id: "approve",
              },
            ]
          : [copy, paste, approve];
      default: {
        const _exhaustive: never = mode;
        return _exhaustive;
      }
    }
  };

  return (
    <NumberedSteps
      steps={[
        ...stepsOfMode(),
        { content: <DocsStep />, id: "docs", indicator: <IconQuestionMark size={16} /> },
      ]}
    />
  );
}

export { AssistantSteps, LinkField, MENU, RichText };
