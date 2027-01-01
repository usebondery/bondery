"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate, PersonChip, ToolbarMenuButton } from "@bondery/mantine-next";
import { Button, Group, Paper, SegmentedControl, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconArrowMerge, IconEye, IconEyeOff, IconRefresh } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { AddressMissList } from "@/components/address-pins/AddressMissList";
import { MergeRecommendationCard } from "@/components/contacts/MergeRecommendationCard";
import classes from "@/components/contacts/MergeRecommendationCard.module.css";
import { EnrichRecommendationCard } from "@/components/extension/EnrichRecommendationCard";
import { EmptyState } from "@/components/shell/message/EmptyState";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageWrapper } from "@/components/shell/PageWrapper";
import {
  useCommonTranslations,
  useEmptyPageTranslations,
  useFixContactsPageTranslations,
  useMergeWithModalTranslations,
} from "@/lib/i18n/generated/hooks";
import { syncMergeRecommendationsAfterChange } from "@/lib/merge/syncMergeRecommendations";
import { useAddressesWithoutPinQuery } from "@/lib/query/hooks/useAddressPins";
import {
  useEnrichQueueCountQuery,
  useEnrichQueueStatusQuery,
} from "@/lib/query/hooks/useEnrichQueue";
import {
  useMergeRecommendationsQuery,
  useRefreshMergeRecommendationsMutation,
  useRestoreMergeRecommendationMutation,
} from "@/lib/query/hooks/useMergeRecommendations";
import toolbarClasses from "./components/FixToolbar.module.css";

export function FixClient() {
  const tCommon = useCommonTranslations();

  const t = useFixContactsPageTranslations();
  const tEmpty = useEmptyPageTranslations();
  const tMerge = useMergeWithModalTranslations();
  const [showDeclined, setShowDeclined] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);
  const [restoringIds, setRestoringIds] = useState<Set<string>>(new Set());
  const queryClient = useQueryClient();
  const didBootstrapRefreshRef = useRef<boolean>(false);

  const { data: recommendations, isFetching: isListFetching } =
    useMergeRecommendationsQuery(showDeclined);
  const { data: eligibleCount = 0 } = useEnrichQueueCountQuery();
  const { data: queueStatus = null } = useEnrichQueueStatusQuery();
  const addressMisses = useAddressesWithoutPinQuery(showDeclined);
  const addressMissCount = addressMisses.data?.pages[0]?.pagination.totalCount ?? 0;
  const refreshMutation = useRefreshMergeRecommendationsMutation();
  const restoreMutation = useRestoreMergeRecommendationMutation();

  useEffect(() => {
    if (
      didBootstrapRefreshRef.current ||
      showDeclined ||
      isListFetching ||
      recommendations === null ||
      recommendations === undefined
    ) {
      return;
    }
    if (recommendations.length > 0) {
      didBootstrapRefreshRef.current = true;
      return;
    }
    didBootstrapRefreshRef.current = true;
    detachPromise(syncMergeRecommendationsAfterChange(queryClient, { requestRefresh: true }));
  }, [isListFetching, queryClient, recommendations, showDeclined]);

  const handleRefreshSuggestions = async () => {
    try {
      await refreshMutation.mutateAsync();
      setShowDeclined(false);
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("CouldNotRefresh"),
        }),
      );
    }
  };

  const handleRecommendationViewChange = (nextView: "active" | "hidden") => {
    setShowDeclined(nextView === "hidden");
  };

  const handleRestore = async (recommendationId: string) => {
    setRestoringIds((prev) => new Set(prev).add(recommendationId));

    try {
      await restoreMutation.mutateAsync(recommendationId);
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("CouldNotRestore"),
        }),
      );
    } finally {
      setRestoringIds((prev) => {
        const next = new Set(prev);
        next.delete(recommendationId);
        return next;
      });
    }
  };

  const isRefreshing = isListFetching || refreshMutation.isPending;
  const isEmpty = recommendations?.length === 0 && addressMissCount === 0;
  const hasNothingToFix = !showDeclined && isEmpty;

  const resolveValue = () => {
    if (recommendations === null || recommendations === undefined || addressMisses.isLoading) {
      return null;
    }
    if (hasNothingToFix) {
      return (
        <EmptyState
          action={{
            icon: IconRefresh,
            isLoading: refreshMutation.isPending,
            label: t("RefreshSuggestions"),
            onClick: () => {
              // The drawing plays again, so a search that finds nothing still shows an answer.
              setRefreshCount((count) => count + 1);
              detachPromise(handleRefreshSuggestions());
            },
          }}
          art="duplicates"
          artKey={refreshCount}
          text={tEmpty("DuplicatesText")}
          title={tEmpty("DuplicatesTitle")}
        />
      );
    }
    if (isEmpty) {
      return (
        <EmptyState
          action={{
            icon: IconEye,
            label: tEmpty("HiddenAction"),
            onClick: () => setShowDeclined(false),
          }}
          art="hidden"
          text={tEmpty("HiddenText")}
          title={tEmpty("HiddenTitle")}
        />
      );
    }
    return (
      <Stack gap="sm">
        {recommendations.map((recommendation) =>
          showDeclined ? (
            <Paper
              className={classes["card"]}
              key={recommendation.id}
              p="md"
              radius="md"
              withBorder
            >
              <div className={classes["pair"]}>
                <div className={classes["person"]}>
                  <PersonChip
                    isClickable
                    person={recommendation.leftPerson}
                    prefetch={false}
                    truncate
                  />
                </div>
                <Text c="dimmed" className={classes["label"]} fw={500} size="sm">
                  {tMerge("MergeWithLabel")}
                </Text>
                <div className={classes["person"]}>
                  <PersonChip
                    isClickable
                    person={recommendation.rightPerson}
                    prefetch={false}
                    truncate
                  />
                </div>
              </div>
              <div className={classes["actions"]}>
                <Button
                  leftSection={<IconRefresh size={16} />}
                  loading={restoringIds.has(recommendation.id)}
                  onClick={() => detachPromise(handleRestore(recommendation.id))}
                  variant="default"
                >
                  {t("RestoreSuggestion")}
                </Button>
              </div>
            </Paper>
          ) : (
            <MergeRecommendationCard
              contacts={[recommendation.leftPerson, recommendation.rightPerson]}
              key={recommendation.id}
              recommendation={recommendation}
            />
          ),
        )}
        <AddressMissList isKept={showDeclined} key={showDeclined ? "kept" : "missing"} />
      </Stack>
    );
  };
  const viewControls = (
    <Group gap="sm" wrap="nowrap">
      <SegmentedControl
        className={toolbarClasses["view"]}
        classNames={{ label: toolbarClasses["viewLabel"] ?? "" }}
        data={[
          {
            label: (
              <Group gap={6} wrap="nowrap">
                <IconEye size={14} />
                <span>{t("ActiveRecommendations")}</span>
              </Group>
            ),
            value: "active",
          },
          {
            label: (
              <Group gap={6} wrap="nowrap">
                <IconEyeOff size={14} />
                <span>{t("HiddenRecommendations")}</span>
              </Group>
            ),
            value: "hidden",
          },
        ]}
        disabled={isRefreshing}
        onChange={(value) => handleRecommendationViewChange(value as "active" | "hidden")}
        value={showDeclined ? "hidden" : "active"}
      />
      {hasNothingToFix ? null : (
        <ToolbarMenuButton
          icon={<IconRefresh size={16} />}
          loading={refreshMutation.isPending}
          onClick={() => detachPromise(handleRefreshSuggestions())}
        >
          {t("RefreshSuggestions")}
        </ToolbarMenuButton>
      )}
    </Group>
  );

  return (
    <PageWrapper>
      <Stack gap="xl">
        <PageHeader
          controls={viewControls}
          helpDoc="concepts.merge"
          helpLabel={t("Description")}
          icon={IconArrowMerge}
          title={t("Title")}
        />

        {!showDeclined && (
          <EnrichRecommendationCard target={{ eligibleCount, queueStatus, type: "all" }} />
        )}

        {resolveValue()}
      </Stack>
    </PageWrapper>
  );
}
