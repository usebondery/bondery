"use client";

import { PersonChip, StatusNotificationContent } from "@bondery/mantine-next";
import { Group } from "@mantine/core";
import { useSyncExternalStore } from "react";
import { defaultState, getState, subscribe } from "@/lib/extension/enrichBatchStore";
import { useEnrichFromLinkedInTranslations } from "@/lib/i18n/generated/hooks";

/**
 * Live notification body for the batch LinkedIn enrichment status tray.
 *
 * This component is passed as the `message` to a persistent Mantine
 * notification. Because it subscribes directly to `enrichBatchStore` via
 * `useSyncExternalStore`, it re-renders itself on every state change without
 * any external `notifications.update()` calls.
 */
export function EnrichStatusNotificationContent() {
  const t = useEnrichFromLinkedInTranslations();
  const { completed, failed, totalEligible, currentPerson } = useSyncExternalStore(
    subscribe,
    getState,
    () => defaultState,
  );

  const progress = totalEligible > 0 ? ((completed + failed) / totalEligible) * 100 : 0;

  return (
    <StatusNotificationContent
      count={totalEligible > 0 ? t("ProgressCount", { completed, totalEligible }) : undefined}
      progress={
        totalEligible > 0
          ? { color: "blue", label: t("EnrichingTitle"), percent: progress }
          : undefined
      }
    >
      {currentPerson ? (
        <Group align="center" gap="xs" wrap="nowrap">
          <span style={{ whiteSpace: "nowrap" }}>{t("CurrentlyEnriching")}</span>
          <PersonChip isClickable openInNewTab person={currentPerson} size="sm" />
        </Group>
      ) : null}
    </StatusNotificationContent>
  );
}
