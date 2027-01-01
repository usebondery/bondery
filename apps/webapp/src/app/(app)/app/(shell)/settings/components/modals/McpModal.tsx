"use client";

import { useIsPhone } from "@bondery/mantine-next/utils/useIsPhone";
import { Center, Loader, Stack, Text } from "@mantine/core";
import { useOs } from "@mantine/hooks";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { type AssistantId, latestConnections, mcpServerUrl } from "@/lib/mcp/assistants";
import { useModalDismiss } from "@/lib/modals";
import { routeSettings } from "@/lib/navigation/route/settings";
import { useHasPeopleQuery } from "@/lib/query/hooks/useHome";
import { useMcpConsentsQuery } from "@/lib/query/hooks/useMcpConsents";
import { AssistantList } from "../mcp/AssistantList";
import { AssistantPane } from "../mcp/AssistantPane";
import classes from "../mcp/AssistantSetup.module.css";

/** The assistant beside the list before a person picks one. */
const DEFAULT_ASSISTANT: AssistantId = "claude";

interface McpModalProps {
  apiBaseUrl: string;
  /** Opens at this assistant, for a person who comes from the link of their phone. */
  initialAssistant: AssistantId | null;
  modalId: string;
}

/**
 * Connects an assistant. A phone shows the list, then one assistant. From `sm` up both are side by
 * side. It looks for a new connection as long as it is open.
 */
export function McpModal({ apiBaseUrl, initialAssistant, modalId }: McpModalProps) {
  const t = useSettingsPageTranslations("AiAssistants");
  const router = useRouter();
  const { closeModal } = useModalDismiss(modalId, false);
  const isPhone = useIsPhone() ?? false;
  const os = useOs({ getValueInEffect: false });
  const { data: consents, isPending } = useMcpConsentsQuery({ isWatching: true });
  const { data: hasPeople = true } = useHasPeopleQuery();
  const [selected, setSelected] = useState(initialAssistant);

  if (isPending) {
    return (
      <Center mih={240}>
        <Loader />
      </Center>
    );
  }

  const isMobileOs = os === "ios" || os === "android";
  const mcpUrl = mcpServerUrl(apiBaseUrl);
  const connections = latestConnections(consents ?? []);
  const active = selected ?? (isPhone ? null : DEFAULT_ASSISTANT);
  const showsList = !isPhone || active === null;

  return (
    <Stack gap="md">
      {showsList ? (
        <Text c="dimmed" size="sm">
          {t("SectionDescription")}
        </Text>
      ) : null}
      <div className={classes["panes"]}>
        {showsList ? (
          <AssistantList
            active={active}
            connections={connections}
            isMobileOs={isMobileOs}
            mcpUrl={mcpUrl}
            onSelect={setSelected}
          />
        ) : null}
        {active ? (
          <AssistantPane
            assistant={active}
            connection={connections.get(active)}
            hasPeople={hasPeople}
            isMobileOs={isMobileOs}
            isPhone={isPhone}
            key={active}
            mcpUrl={mcpUrl}
            onBack={isPhone ? () => setSelected(null) : undefined}
            onDone={closeModal}
            onImport={() => {
              closeModal();
              router.push(routeSettings("sources"));
            }}
          />
        ) : null}
      </div>
    </Stack>
  );
}
