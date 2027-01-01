"use client";

import { docHref } from "@bondery/helpers";
import { ModalFooter } from "@bondery/mantine-next";
import { Code } from "@mantine/core";
import { IconBook } from "@tabler/icons-react";
import type { ConnectApp } from "@/lib/auth/oauth-client-app";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { AssistantPaneLayout } from "./AssistantPaneLayout";

interface AssistantUnreachableProps {
  app: ConnectApp | undefined;
  mcpUrl: string;
  name: string;
  onBack: (() => void) | undefined;
}

/** A cloud assistant cannot open an address of the home network. */
export function AssistantUnreachable({ app, mcpUrl, name, onBack }: AssistantUnreachableProps) {
  const t = useSettingsPageTranslations("AiAssistants");
  const tCommon = useCommonTranslations();

  return (
    <AssistantPaneLayout
      app={app}
      artState="failed"
      description={t("UnreachableDescription", { name })}
      footer={
        <ModalFooter
          actionHref={`${docHref("bondery.mcp")}#public-address`}
          actionLabel={t("GuideButton")}
          actionLeftSection={<IconBook size={16} />}
          actionRel="noopener noreferrer"
          actionTarget="_blank"
          backLabel={tCommon("actions.back")}
          mt="auto"
          onBack={onBack}
        />
      }
      title={t("UnreachableTitle", { name })}
    >
      <Code block style={{ overflowWrap: "anywhere", whiteSpace: "pre-wrap" }} ta="center">
        {mcpUrl}
      </Code>
    </AssistantPaneLayout>
  );
}
