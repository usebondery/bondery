"use client";

import { ModalFooter } from "@bondery/mantine-next";
import { List, Text } from "@mantine/core";
import { IconExternalLink } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import type { KnownAssistantId } from "@/lib/mcp/assistants";
import { AssistantPaneLayout } from "./AssistantPaneLayout";
import { MENU, RichText } from "./AssistantSteps";

/** A setup takes less than this. After it, the screen says what can be wrong, and still looks. */
const SLOW_AFTER_MS = 120_000;
/** The choice in the dialog of Claude, as Claude shows it. */
const CLAUDE_OAUTH_CLIENT = "Use Claude’s published identity";

interface AssistantWaitingProps {
  assistant: KnownAssistantId;
  /** Opens the assistant again at the same page. */
  href: string;
  isPlugin: boolean;
  name: string;
  onBack: (() => void) | undefined;
  onShowSteps: () => void;
}

function SlowReasons({
  assistant,
  isPlugin,
  name,
}: Pick<AssistantWaitingProps, "assistant" | "isPlugin" | "name">) {
  const t = useSettingsPageTranslations("AiAssistants");

  if (assistant !== "claude") {
    return (
      <Text size="sm" ta="center">
        {assistant === "hermes" ? t("HintHermes") : t("HintPlan", { name })}
      </Text>
    );
  }
  return (
    <List size="sm" spacing="xs">
      {isPlugin ? (
        <List.Item>
          <RichText i18nKey="ReasonConnect" values={{ button: MENU.connect }} />
        </List.Item>
      ) : null}
      <List.Item>
        <RichText i18nKey="ReasonOAuth" values={{ option: CLAUDE_OAUTH_CLIENT }} />
      </List.Item>
      <List.Item>{t("ReasonWork")}</List.Item>
    </List>
  );
}

/** The person is in the other app. The pane replaces this screen when the connection arrives. */
export function AssistantWaiting({
  assistant,
  href,
  isPlugin,
  name,
  onBack,
  onShowSteps,
}: AssistantWaitingProps) {
  const t = useSettingsPageTranslations("AiAssistants");
  const tCommon = useCommonTranslations();
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsSlow(true), SLOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <AssistantPaneLayout
      app={assistant}
      artState="connecting"
      description={isSlow ? t("SlowDescription") : t("WaitingDescription", { name })}
      footer={
        <ModalFooter
          actionHref={href}
          actionLabel={t("OpenAgainButton", { name })}
          actionLeftSection={<IconExternalLink size={16} />}
          actionRel="noopener noreferrer"
          actionTarget={assistant === "hermes" ? undefined : "_blank"}
          actionVariant={isSlow ? "filled" : "default"}
          backLabel={tCommon("actions.back")}
          cancelLabel={t("ShowStepsButton")}
          mt="auto"
          onBack={onBack}
          onCancel={onShowSteps}
        />
      }
      isLoading={!isSlow}
      title={isSlow ? t("SlowTitle") : t("WaitingTitle", { name })}
    >
      {isSlow ? <SlowReasons assistant={assistant} isPlugin={isPlugin} name={name} /> : null}
    </AssistantPaneLayout>
  );
}
