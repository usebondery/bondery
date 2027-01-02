"use client";

import { detachPromise } from "@bondery/helpers/async";
import { StatusNotificationContent } from "@bondery/mantine-next";
import { Button } from "@mantine/core";
import { IconPlayerPlayFilled, IconTrash } from "@tabler/icons-react";
import { useSyncExternalStore } from "react";
import { defaultState, getState, subscribe } from "@/lib/extension/enrichBatchStore";
import { useEnrichFromLinkedInTranslations } from "@/lib/i18n/generated/hooks";
import { useBatchEnrichFromLinkedIn } from "./useBatchEnrichFromLinkedIn";

/**
 * Live notification body for the interrupted-enrichment resume prompt.
 */
export function EnrichResumeNotificationContent() {
  const t = useEnrichFromLinkedInTranslations();
  const { resume, discard } = useBatchEnrichFromLinkedIn();

  const { pendingQueueStatus } = useSyncExternalStore(subscribe, getState, () => defaultState);

  if (!pendingQueueStatus) {
    return null;
  }

  const { completed, failed, pending } = pendingQueueStatus;

  const handleResume = () => {
    detachPromise(resume(pendingQueueStatus));
  };
  const handleDiscard = async () => {
    await discard();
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
      count={t("ProgressCount", { completed, totalEligible: completed + failed + pending })}
    >
      {t("ResumeDescription")}
    </StatusNotificationContent>
  );
}
