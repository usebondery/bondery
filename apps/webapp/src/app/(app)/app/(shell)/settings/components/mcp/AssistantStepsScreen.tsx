"use client";

import { ModalFooter } from "@bondery/mantine-next";
import { Text } from "@mantine/core";
import { IconCopy, IconExternalLink } from "@tabler/icons-react";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import type { AssistantId, StepsMode } from "@/lib/mcp/assistants";
import { AssistantPaneLayout } from "./AssistantPaneLayout";
import { AssistantSteps } from "./AssistantSteps";
import { setupUrl } from "./assistantLinks";

interface AssistantStepsScreenProps {
  assistant: AssistantId;
  mcpUrl: string;
  mode: StepsMode;
  name: string;
  onBack: (() => void) | undefined;
  onCopyLink: () => void;
  /** The person went to the assistant. */
  onOpen: () => void;
}

/** The steps, and one main button that does the first step and opens the assistant. */
export function AssistantStepsScreen({
  assistant,
  mcpUrl,
  mode,
  name,
  onBack,
  onCopyLink,
  onOpen,
}: AssistantStepsScreenProps) {
  const t = useSettingsPageTranslations("AiAssistants");
  const tCommon = useCommonTranslations();
  const footerProps = { backLabel: tCommon("actions.back"), mt: "auto", onBack } as const;
  const steps = <AssistantSteps assistant={assistant} mcpUrl={mcpUrl} mode={mode} />;

  if (assistant === "other") {
    return (
      <AssistantPaneLayout
        app={undefined}
        artState="idle"
        footer={
          <ModalFooter
            {...footerProps}
            actionLabel={t("LinkLabel")}
            actionLeftSection={<IconCopy size={16} />}
            onAction={onCopyLink}
          />
        }
        title={name}
      >
        {steps}
      </AssistantPaneLayout>
    );
  }

  const isPaste = mode === "paste";
  const isHermes = assistant === "hermes";

  return (
    <AssistantPaneLayout
      app={assistant}
      artState="idle"
      footer={
        <ModalFooter
          {...footerProps}
          actionHref={setupUrl(assistant, mode, mcpUrl)}
          actionLabel={t(isPaste ? "CopyLinkAndOpenButton" : "OpenButton", { name })}
          actionLeftSection={isPaste ? <IconCopy size={16} /> : <IconExternalLink size={16} />}
          actionRel="noopener noreferrer"
          actionTarget={isHermes ? undefined : "_blank"}
          onAction={() => {
            if (isPaste) {
              onCopyLink();
            }
            onOpen();
          }}
        />
      }
      title={t("SetupTitle", { name })}
    >
      {steps}
      {assistant === "claude" ? null : (
        <Text c="dimmed" size="xs">
          {isHermes ? t("HintHermes") : t("HintPlan", { name })}
        </Text>
      )}
    </AssistantPaneLayout>
  );
}
