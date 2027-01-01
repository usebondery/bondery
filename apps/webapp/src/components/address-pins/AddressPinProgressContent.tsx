"use client";

import { Group, Progress, Stack, Text } from "@mantine/core";
import { useAddressPinsTranslations } from "@/lib/i18n/generated/hooks";
import { useAddressPinProgressQuery } from "@/lib/query/hooks/useAddressPins";

interface AddressPinProgressContentProps {
  /** The map service does not answer, so nothing runs now. */
  isDelayed: boolean;
}

/** Live body of the map pin card. It reads the query, so the card needs no update call. */
export function AddressPinProgressContent({ isDelayed }: AddressPinProgressContentProps) {
  const t = useAddressPinsTranslations();
  const { data: progress } = useAddressPinProgressQuery();
  const { completedCount = 0, totalCount = 0 } = progress ?? {};

  return (
    <Stack gap="xs" mt={4}>
      <Group align="center" justify="space-between" wrap="nowrap">
        <Text c="dimmed" size="xs">
          {isDelayed ? t("DelayedHint") : t("WorkingHint")}
        </Text>
        <Text c="dimmed" size="xs" style={{ whiteSpace: "nowrap" }}>
          {t("ProgressCount", { completed: completedCount, total: totalCount })}
        </Text>
      </Group>
      <Progress
        aria-label={isDelayed ? t("DelayedTitle") : t("WorkingTitle")}
        color={isDelayed ? "gray" : "green"}
        size="md"
        value={totalCount > 0 ? (completedCount / totalCount) * 100 : 0}
      />
    </Stack>
  );
}
