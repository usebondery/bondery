"use client";

import { detachPromise } from "@bondery/helpers/async";
import { HelpButton, PersonChip } from "@bondery/mantine-next";
import { Box, Button, Group, Loader, Progress, Text, Tooltip } from "@mantine/core";
import {
  IconBrandLinkedin,
  IconPlayerPause,
  IconPlayerPlayFilled,
  IconTrash,
} from "@tabler/icons-react";
import { RecommendationCard } from "@/components/contacts/RecommendationCard";
import { useBatchEnrichFromLinkedIn } from "@/components/extension/useBatchEnrichFromLinkedIn";
import { useEnrichRecommendationCardTranslations } from "@/lib/i18n/generated/hooks";

interface QueueStatus {
  completed: number;
  failed: number;
  pending: number;
}

interface EnrichRecommendationCardProps {
  /** One contact on a person page, or every contact that can be enriched on Fix & merge. */
  target:
    | { eligibleCount: number; queueStatus: QueueStatus | null; type: "all" }
    | { linkedinHandle: string | null; personId: string; type: "person" };
}

/**
 * Recommends LinkedIn enrichment, on a person page and on Fix & merge.
 *
 * Both use the same batch queue, so `EnrichStatusNotificationManager` shows the progress of either
 * one. When a run was interrupted, the card offers to resume or discard it.
 */
export function EnrichRecommendationCard({ target }: EnrichRecommendationCardProps) {
  const t = useEnrichRecommendationCardTranslations();
  const {
    start,
    startForPerson,
    resume,
    pause,
    discard,
    isLoading,
    isRunning,
    isPausing,
    totalEligible,
    completed,
    failed,
    currentPerson,
    pendingQueueStatus,
  } = useBatchEnrichFromLinkedIn();

  // After a pause, pendingQueueStatus is set in the store immediately.
  // Fall back to the server-provided queueStatus for the initial page load case.
  const effectiveQueueStatus =
    pendingQueueStatus ?? (target.type === "all" ? target.queueStatus : null);
  const hasInterruptedRun =
    effectiveQueueStatus !== null && effectiveQueueStatus.pending > 0 && !isRunning && !isLoading;

  const hasNobodyToEnrich = target.type === "all" && target.eligibleCount === 0;
  if (hasNobodyToEnrich && !isRunning && !isLoading && !hasInterruptedRun) {
    return null;
  }

  const handleStart = () =>
    target.type === "all" ? start() : startForPerson(target.personId, target.linkedinHandle);
  const handleResume = () => {
    if (effectiveQueueStatus) {
      detachPromise(resume(effectiveQueueStatus));
    }
  };
  const handleDiscard = async () => {
    await discard();
  };

  const resolveStatusText = () => {
    if (isRunning) {
      if (failed > 0) {
        return t("ProgressLabelWithFailed", { completed, failed, totalEligible });
      }
      return t("ProgressLabel", { completed, totalEligible });
    }
    if (hasInterruptedRun && effectiveQueueStatus) {
      return t("ResumeLabel", {
        completed: effectiveQueueStatus.completed,
        pending: effectiveQueueStatus.pending,
      });
    }
    return target.type === "all"
      ? t("EligibleLabel", { count: target.eligibleCount })
      : t("PersonEligibleLabel");
  };
  const statusText = resolveStatusText();

  const resolveActions = () => {
    if (isRunning) {
      return (
        <Tooltip disabled={!isPausing} label={t("PausingTooltip")}>
          <Box component="span" display="inline-block">
            <Button
              disabled={isPausing}
              fullWidth
              leftSection={<IconPlayerPause size={16} />}
              onClick={pause}
              variant="default"
            >
              {t("Pause")}
            </Button>
          </Box>
        </Tooltip>
      );
    }
    if (hasInterruptedRun) {
      return (
        <>
          <Button leftSection={<IconTrash size={16} />} onClick={handleDiscard} variant="default">
            {t("SkipRemaining")}
          </Button>
          <Button
            color="blue"
            leftSection={<IconPlayerPlayFilled size={16} />}
            onClick={handleResume}
          >
            {t("Resume")}
          </Button>
        </>
      );
    }
    return (
      <Button
        color="blue"
        leftSection={
          isLoading ? <Loader color="white" size={14} /> : <IconBrandLinkedin size={16} />
        }
        onClick={handleStart}
      >
        {target.type === "all" ? t("EnrichAll") : t("Enrich")}
      </Button>
    );
  };
  const actions = resolveActions();

  return (
    <RecommendationCard
      accent="blue"
      actions={actions}
      badgeIcon={<IconBrandLinkedin color="var(--mantine-color-blue-6)" size={14} />}
      badgeLabel={t("Badge")}
      badgeTooltip={null}
    >
      <Group align="center" gap={4} wrap="nowrap">
        <Text fw={500} size="sm">
          {statusText}
        </Text>
        <HelpButton
          doc="bondery.chrome-extension.enriching-contact"
          label={target.type === "all" ? t("Tooltip") : t("HelpTooltip")}
        />
      </Group>
      {isRunning && currentPerson ? (
        <Group align="center" gap="xs" wrap="nowrap">
          <Text c="dimmed" size="xs">
            {t("CurrentlyEnriching")}
          </Text>
          <PersonChip isClickable openInNewTab person={currentPerson} size="sm" />
        </Group>
      ) : null}
      {isRunning && totalEligible > 0 ? (
        <Progress color="blue" size="md" value={((completed + failed) / totalEligible) * 100} />
      ) : null}
    </RecommendationCard>
  );
}
