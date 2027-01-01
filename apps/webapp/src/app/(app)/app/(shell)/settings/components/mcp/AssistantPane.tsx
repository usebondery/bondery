"use client";

import { detachPromise } from "@bondery/helpers/async";
import type { McpConsentListItem } from "@bondery/schemas";
import { VisuallyHidden } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { mcpAccessFromScopes } from "@/lib/auth/mcp-access";
import { resolveOAuthClientApp } from "@/lib/auth/oauth-client-app";
import { copyWithNotification } from "@/lib/clipboard/copyWithNotification";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import {
  ASSISTANT_NAMES,
  type AssistantId,
  connectionVersion,
  resolveSetupMode,
} from "@/lib/mcp/assistants";
import { AssistantConnected } from "./AssistantConnected";
import { AssistantNeedsComputer } from "./AssistantNeedsComputer";
import classes from "./AssistantSetup.module.css";
import { AssistantStepsScreen } from "./AssistantStepsScreen";
import { AssistantUnreachable } from "./AssistantUnreachable";
import { AssistantWaiting } from "./AssistantWaiting";
import { setupUrl } from "./assistantLinks";

interface AssistantPaneProps {
  assistant: AssistantId;
  /** The last approved connection of this assistant. */
  connection: McpConsentListItem | undefined;
  hasPeople: boolean;
  isMobileOs: boolean;
  isPhone: boolean;
  mcpUrl: string;
  /** Back to the list. Leave it out when the list is beside the pane. */
  onBack: (() => void) | undefined;
  onDone: () => void;
  onImport: () => void;
}

/**
 * Moves the focus to the title when the screen changes, because the pressed button is gone. Beside
 * the list, the first screen leaves the focus on the chosen row.
 */
function useHeadingFocus(view: string, isPhone: boolean) {
  const paneRef = useRef<HTMLDivElement>(null);
  const previousViewRef = useRef(isPhone ? null : view);

  useEffect(() => {
    if (previousViewRef.current !== view) {
      previousViewRef.current = view;
      paneRef.current?.querySelector<HTMLElement>("[data-pane-heading]")?.focus();
    }
  }, [view]);

  return paneRef;
}

/** The setup of one assistant: steps, waiting, and the result. Give it a key per assistant. */
export function AssistantPane({
  assistant,
  connection,
  hasPeople,
  isMobileOs,
  isPhone,
  mcpUrl,
  onBack,
  onDone,
  onImport,
}: AssistantPaneProps) {
  const t = useSettingsPageTranslations("AiAssistants");
  const tCommon = useCommonTranslations();
  const version = connection ? connectionVersion(connection) : null;
  const [versionAtStart] = useState(version);
  // "Another assistant" is for the next app, so an app that is connected already is not the result.
  const [ignoredVersion, setIgnoredVersion] = useState(assistant === "other" ? version : null);
  const [isWaiting, setIsWaiting] = useState(false);

  const mode = resolveSetupMode(assistant, { isMobileOs, mcpUrl });
  const result = connection && version !== ignoredVersion ? connection : null;
  const app =
    assistant === "other" ? result && resolveOAuthClientApp(result.clientId, "") : assistant;
  const resolvedApp = app ?? undefined;
  const assistantName = assistant === "other" ? t("OtherName") : ASSISTANT_NAMES[assistant];
  const name = assistant === "other" && result ? result.clientName : assistantName;

  const view = (() => {
    if (result) {
      return "connected";
    }
    if (mode === "computer" || mode === "unreachable") {
      return mode;
    }
    return isWaiting ? "waiting" : "steps";
  })();
  const paneRef = useHeadingFocus(view, isPhone);

  const copy = (text: string, successTitle: string) =>
    detachPromise(
      copyWithNotification({
        errorDescription: tCommon("feedback.copyFailedDescription"),
        errorTitle: tCommon("feedback.couldNotCopy"),
        successTitle,
        text,
      }),
    );

  const announce = () => {
    if (view === "connected") {
      return t("ConnectedTitle", { name });
    }
    return view === "waiting" ? t("WaitingTitle", { name }) : "";
  };

  const renderView = () => {
    if (result) {
      return (
        <AssistantConnected
          app={resolvedApp}
          assistant={assistant}
          connection={result}
          hasPeople={hasPeople}
          name={name}
          onBack={onBack}
          onConnectAgain={
            version === versionAtStart
              ? () => {
                  setIgnoredVersion(version);
                  setIsWaiting(false);
                }
              : undefined
          }
          onCopy={(text) => copy(text, t("QuestionCopiedTitle"))}
          onDone={onDone}
          onImport={onImport}
        />
      );
    }
    if (mode === "unreachable") {
      return <AssistantUnreachable app={resolvedApp} mcpUrl={mcpUrl} name={name} onBack={onBack} />;
    }
    if (mode === "computer") {
      return (
        <AssistantNeedsComputer
          app={resolvedApp}
          assistant={assistant}
          name={name}
          onBack={onBack}
        />
      );
    }
    if (isWaiting && assistant !== "other") {
      return (
        <AssistantWaiting
          assistant={assistant}
          href={setupUrl(assistant, mode, mcpUrl)}
          isPlugin={mode === "plugin"}
          name={name}
          onBack={onBack}
          onShowSteps={() => setIsWaiting(false)}
        />
      );
    }
    return (
      <AssistantStepsScreen
        assistant={assistant}
        mcpUrl={mcpUrl}
        mode={mode}
        name={name}
        onBack={onBack}
        onCopyLink={() => copy(mcpUrl, t("LinkCopiedTitle"))}
        onOpen={() => {
          // A new approval changes nothing when the assistant has Full access, so none would arrive.
          setIsWaiting(!connection || mcpAccessFromScopes(connection.scopes) !== "full");
        }}
      />
    );
  };

  return (
    <div className={classes["pane"]} ref={paneRef}>
      <VisuallyHidden role="status">{announce()}</VisuallyHidden>
      {renderView()}
    </div>
  );
}
