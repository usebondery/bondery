"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { ActionIconButton, errorNotificationTemplate } from "@bondery/mantine-next";
import type { ContactSelectable, UserSettings } from "@bondery/schemas";
import { Group, Paper, Progress, Stack, Text, Title } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconX } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { openNewActivityModal } from "@/app/(app)/app/(shell)/interactions/components/openNewActivityModal";
import { openAddContactModal } from "@/app/(app)/app/(shell)/people/components/modals/openAddContactModal";
import {
  buildGettingStartedState,
  type GettingStartedTaskId,
  parseGettingStartedSettings,
} from "@/lib/home/gettingStartedItems";
import { useCommonTranslations, useHomePageTranslations } from "@/lib/i18n/generated/hooks";
import { routeSettings } from "@/lib/navigation/route/settings";
import { useDismissGettingStartedMutation } from "@/lib/query/hooks/useSettings";
import { ProgressRailItem } from "./ProgressRailItem";

interface GettingStartedProgressRailProps {
  hasInteraction: boolean;
  settingsData?: UserSettings;

  timelineContacts: ContactSelectable[];

  totalContacts: number;
}

const TASK_LABEL_KEYS = {
  addContacts: "Tasks.AddContacts",
  importContacts: "Tasks.ImportContacts",
  logInteraction: "Tasks.LogInteraction",
} as const satisfies Record<
  GettingStartedTaskId,
  "Tasks.AddContacts" | "Tasks.ImportContacts" | "Tasks.LogInteraction"
>;

export function GettingStartedProgressRail({
  settingsData,

  totalContacts,

  hasInteraction,

  timelineContacts,
}: GettingStartedProgressRailProps) {
  const t = useHomePageTranslations("ProgressRail");
  const tCommon = useCommonTranslations();

  const router = useRouter();

  const dismissMutation = useDismissGettingStartedMutation();

  const parsedSettings = parseGettingStartedSettings(settingsData);

  const state = buildGettingStartedState({
    hasInteraction,
    settings: parsedSettings,

    totalContacts,
  });

  if (!state.showRail) {
    return null;
  }

  const awaitingPlatform = parsedSettings.importFollowupPlatform;

  const handleDismissRail = async () => {
    try {
      await dismissMutation.mutateAsync();
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("CouldNotDismiss"),
        }),
      );
    }
  };

  const handleTaskAction = (taskId: GettingStartedTaskId) => {
    switch (taskId) {
      case "importContacts":
        router.push(routeSettings("data-management"));

        return;

      case "addContacts":
        openAddContactModal();

        return;

      case "logInteraction":
        openNewActivityModal({ contacts: timelineContacts });

        return;

      default:
        return;
    }
  };

  const progressValue = (state.completedCount / state.totalCount) * 100;

  return (
    <Paper p="md" radius="md" withBorder>
      <Stack gap="md">
        <Group align="flex-start" justify="space-between" wrap="nowrap">
          <Stack gap={4} style={{ flex: 1 }}>
            <Title order={5}>{t("Title")}</Title>

            <Text c="dimmed" size="sm">
              {t("Progress", {
                completed: state.completedCount,

                total: state.totalCount,
              })}
            </Text>
          </Stack>

          <ActionIconButton
            aria-label={t("Dismiss")}
            color="gray"
            icon={<IconX />}
            loading={dismissMutation.isPending}
            onClick={() => detachPromise(handleDismissRail())}
            size="sm"
            variant="subtle"
          />
        </Group>

        <Progress radius="xl" size="sm" value={progressValue} />

        <Stack gap="xs">
          {state.tasks.map((task) => {
            const isImport = task.id === "importContacts";

            const showAwaitingHint = isImport && task.isAwaitingExport && awaitingPlatform;

            return (
              <ProgressRailItem
                isComplete={task.isComplete}
                isExpanded={Boolean(showAwaitingHint)}
                key={task.id}
                label={t(TASK_LABEL_KEYS[task.id])}
                onToggle={() => handleTaskAction(task.id)}
              >
                {showAwaitingHint ? (
                  <Text c="dimmed" pl={34} size="sm">
                    {t("AwaitingExport", {
                      platform: awaitingPlatform === "linkedin" ? t("LinkedIn") : t("Instagram"),
                    })}
                  </Text>
                ) : null}
              </ProgressRailItem>
            );
          })}
        </Stack>
      </Stack>
    </Paper>
  );
}
