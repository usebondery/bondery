"use client";

import { StatusNotificationContent } from "@bondery/mantine-next";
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
    <StatusNotificationContent
      count={t("ProgressCount", { completed: completedCount, total: totalCount })}
      isWorking={!isDelayed}
      progress={{
        color: isDelayed ? "gray" : "green",
        label: isDelayed ? t("DelayedTitle") : t("WorkingTitle"),
        percent: totalCount > 0 ? (completedCount / totalCount) * 100 : 0,
      }}
    >
      {isDelayed ? t("DelayedHint") : t("WorkingHint")}
    </StatusNotificationContent>
  );
}
