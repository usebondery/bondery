"use client";

import { detachPromise } from "@bondery/helpers/async";
import { ModalFooter } from "@bondery/mantine-next";
import { IconShare2 } from "@tabler/icons-react";
import type { ConnectApp } from "@/lib/auth/oauth-client-app";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import type { AssistantId } from "@/lib/mcp/assistants";
import { buildConnectLink } from "@/lib/mcp/connectLink";
import { AssistantPaneLayout } from "./AssistantPaneLayout";
import { LinkField } from "./AssistantSteps";

interface AssistantNeedsComputerProps {
  app: ConnectApp | undefined;
  assistant: AssistantId;
  name: string;
  onBack: (() => void) | undefined;
}

/** Opens the share menu of the phone. A person who closes it changed their mind, so say nothing. */
async function shareLink(url: string, title: string): Promise<void> {
  try {
    await navigator.share({ title, url });
  } catch {
    // The link and its copy button stay on the screen.
  }
}

/** The assistant can add Bondery only on a computer, so the person sends this step there. */
export function AssistantNeedsComputer({
  app,
  assistant,
  name,
  onBack,
}: AssistantNeedsComputerProps) {
  const t = useSettingsPageTranslations("AiAssistants");
  const tCommon = useCommonTranslations();
  const link = buildConnectLink(window.location.origin, assistant);
  const canShare = "share" in navigator;

  return (
    <AssistantPaneLayout
      app={app}
      artState="idle"
      description={t("ComputerDescription", { name })}
      footer={
        <ModalFooter
          actionLabel={canShare ? t("SendLinkButton") : undefined}
          actionLeftSection={<IconShare2 size={16} />}
          backLabel={tCommon("actions.back")}
          mt="auto"
          onAction={() => detachPromise(shareLink(link, t("SetupTitle", { name })))}
          onBack={onBack}
        />
      }
      title={t("ComputerTitle")}
    >
      <LinkField label={t("ComputerLinkLabel")} value={link} />
    </AssistantPaneLayout>
  );
}
