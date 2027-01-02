"use client";

import { statusNotificationTemplate } from "@bondery/mantine-next";
import { Notifications, notifications } from "@mantine/notifications";
import { useEffect, useSyncExternalStore } from "react";
import { defaultState, getState, subscribe } from "@/lib/extension/enrichBatchStore";
import { statusNotificationsStore } from "@/lib/extension/statusNotificationsStore";
import { useEnrichFromLinkedInTranslations } from "@/lib/i18n/generated/hooks";
import { EnrichStatusNotificationContent } from "./EnrichStatusNotificationContent";

const ENRICH_ID = "enrich-status";

/**
 * Renders the corner for every status card, and manages the card of LinkedIn enrichment.
 *
 * The run has one card. It shows the work, and after a pause, or a reload in the middle of the
 * work, it offers Resume and Skip. The card stays the same one, so it moves between the two.
 *
 * Mount once in the authenticated app layout.
 */
export function EnrichStatusNotificationManager() {
  const t = useEnrichFromLinkedInTranslations();
  const { isRunning, pendingQueueStatus } = useSyncExternalStore(
    subscribe,
    getState,
    () => defaultState,
  );

  const pausedQueue =
    !isRunning && pendingQueueStatus && pendingQueueStatus.pending > 0 ? pendingQueueStatus : null;
  const isOpen = isRunning || pausedQueue !== null;

  useEffect(() => {
    if (!isOpen) {
      notifications.hide(ENRICH_ID, statusNotificationsStore);
      return;
    }
    const card = statusNotificationTemplate({
      id: ENRICH_ID,
      message: <EnrichStatusNotificationContent pausedQueue={pausedQueue} />,
      title: pausedQueue ? t("ResumeNotificationTitle") : t("EnrichingTitle"),
    });
    // `show` skips a card that is open, and `update` skips one that is not.
    notifications.show(card, statusNotificationsStore);
    notifications.update(card, statusNotificationsStore);
  }, [isOpen, pausedQueue, t]);

  return (
    <Notifications
      autoClose={false}
      limit={2}
      position="bottom-right"
      store={statusNotificationsStore}
      withAutoCloseProgress
    />
  );
}
