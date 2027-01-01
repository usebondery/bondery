"use client";

import { ModalFooter } from "@bondery/mantine-next";
import type { McpConsentListItem } from "@bondery/schemas";
import { Text } from "@mantine/core";
import { IconCopy, IconFileImport } from "@tabler/icons-react";
import { mcpAccessFromScopes } from "@/lib/auth/mcp-access";
import type { ConnectApp } from "@/lib/auth/oauth-client-app";
import {
  useCommonTranslations,
  usePeoplePageTranslations,
  useSettingsPageTranslations,
} from "@/lib/i18n/generated/hooks";
import type { AssistantId } from "@/lib/mcp/assistants";
import { AssistantPaneLayout } from "./AssistantPaneLayout";
import classes from "./AssistantSetup.module.css";
import { CHAT_URLS } from "./assistantLinks";

interface AssistantConnectedProps {
  app: ConnectApp | undefined;
  assistant: AssistantId;
  connection: McpConsentListItem;
  /** Whether there is somebody to ask about. */
  hasPeople: boolean;
  name: string;
  onBack: (() => void) | undefined;
  /** Leave it out right after the setup, when there is nothing to do again. */
  onConnectAgain: (() => void) | undefined;
  onCopy: (text: string) => void;
  onDone: () => void;
  onImport: () => void;
}

/** The result. The access level and the people in Bondery pick the words and the first question. */
export function AssistantConnected({
  app,
  assistant,
  connection,
  hasPeople,
  name,
  onBack,
  onConnectAgain,
  onCopy,
  onDone,
  onImport,
}: AssistantConnectedProps) {
  const t = useSettingsPageTranslations("AiAssistants");
  const tCommon = useCommonTranslations();
  const tPeople = usePeoplePageTranslations();
  const canWrite = mcpAccessFromScopes(connection.scopes) === "full";
  const chatUrl = assistant === "other" ? undefined : CHAT_URLS[assistant];
  const question = t(canWrite ? "AskFull" : "AskRead");

  const describeAccess = () => {
    if (canWrite) {
      return t(hasPeople ? "ConnectedFull" : "ConnectedFullEmpty");
    }
    return hasPeople
      ? t("ConnectedRead", { access: t("PermissionFullLabel") })
      : t("ConnectedReadEmpty", { name });
  };

  // An assistant that can only read has nothing to find yet, so the people come first.
  const canAsk = canWrite || hasPeople;
  const again = onConnectAgain
    ? { cancelLabel: t("ConnectAgainButton"), onCancel: onConnectAgain }
    : { cancelLabel: tCommon("actions.done"), onCancel: onDone };
  const secondary =
    canAsk && !hasPeople ? { cancelLabel: tPeople("ImportContacts"), onCancel: onImport } : again;
  const askLabel = chatUrl ? t("CopyAndOpenButton", { name }) : t("CopyQuestionButton");

  return (
    <AssistantPaneLayout
      app={app}
      artState="connected"
      description={describeAccess()}
      footer={
        <ModalFooter
          {...secondary}
          actionHref={canAsk ? chatUrl : undefined}
          actionLabel={canAsk ? askLabel : tPeople("ImportContacts")}
          actionLeftSection={canAsk ? <IconCopy size={16} /> : <IconFileImport size={16} />}
          actionRel="noopener noreferrer"
          actionTarget="_blank"
          backLabel={tCommon("actions.back")}
          mt="auto"
          onAction={canAsk ? () => onCopy(question) : onImport}
          onBack={onBack}
        />
      }
      title={t("ConnectedTitle", { name })}
    >
      {canAsk ? (
        <div className={classes["question"]}>
          <Text c="dimmed" size="xs">
            {t("TryAsking")}
          </Text>
          <Text fw={600} size="sm">
            “{question}”
          </Text>
        </div>
      ) : null}
    </AssistantPaneLayout>
  );
}
