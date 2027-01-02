"use client";

import { detachPromise } from "@bondery/helpers/async";
import { PersonChip, StatusNotificationContent } from "@bondery/mantine-next";
import { Button, Group } from "@mantine/core";
import { IconPlayerPlayFilled, IconTrash } from "@tabler/icons-react";
import { useSyncExternalStore } from "react";
import {
  defaultState,
  type EnrichBatchState,
  getState,
  subscribe,
} from "@/lib/extension/enrichBatchStore";
import { useEnrichFromLinkedInTranslations } from "@/lib/i18n/generated/hooks";
import { useBatchEnrichFromLinkedIn } from "./useBatchEnrichFromLinkedIn";

interface EnrichStatusNotificationContentProps {
  /** The rest of a run that stopped early, or `null` while the run works. */
  pausedQueue: EnrichBatchState["pendingQueueStatus"];
}

/**
 * Live body of the LinkedIn enrichment card, for a run that works and for one that is paused.
 *
 * It subscribes to `enrichBatchStore`, so the progress needs no `notifications.update()` call.
 */
export function EnrichStatusNotificationContent({
  pausedQueue,
}: EnrichStatusNotificationContentProps) {
  const t = useEnrichFromLinkedInTranslations();
  const { discard, resume } = useBatchEnrichFromLinkedIn();
  const { currentPerson, ...run } = useSyncExternalStore(subscribe, getState, () => defaultState);

  const { completed, failed } = pausedQueue ?? run;
  const total = pausedQueue ? completed + failed + pausedQueue.pending : run.totalEligible;

  const handleResume = () => {
    if (pausedQueue) {
      detachPromise(resume(pausedQueue));
    }
  };
  const handleDiscard = () => {
    detachPromise(discard());
  };
  const renderDescription = () => {
    if (pausedQueue) {
      return t("ResumeDescription");
    }
    return currentPerson ? (
      <Group align="center" gap="xs" wrap="nowrap">
        <span style={{ whiteSpace: "nowrap" }}>{t("CurrentlyEnriching")}</span>
        <PersonChip isClickable openInNewTab person={currentPerson} size="sm" />
      </Group>
    ) : null;
  };

  return (
    <StatusNotificationContent
      actions={
        <>
          <Button
            leftSection={<IconTrash size={12} />}
            onClick={handleDiscard}
            size="xs"
            variant="default"
          >
            {t("SkipRemaining")}
          </Button>
          <Button
            color="blue"
            leftSection={<IconPlayerPlayFilled size={12} />}
            onClick={handleResume}
            size="xs"
          >
            {t("Resume")}
          </Button>
        </>
      }
      count={t("ProgressCount", { completed, totalEligible: total })}
      isWorking={!pausedQueue}
      progress={{
        color: "blue",
        label: t("EnrichingTitle"),
        percent: total > 0 ? ((completed + failed) / total) * 100 : 0,
      }}
    >
      {renderDescription()}
    </StatusNotificationContent>
  );
}
