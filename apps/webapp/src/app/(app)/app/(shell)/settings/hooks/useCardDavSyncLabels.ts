"use client";

import type { CarddavDevice } from "@bondery/schemas";
import { type DeviceSyncState, getDeviceSyncState } from "@/lib/carddav/deviceStatus";
import { formatRelativeTime } from "@/lib/i18n/formatRelativeTime";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useDateFormatter } from "@/lib/i18n/useDateFormatter";

interface CardDavSyncLabel {
  label: string;
  state: DeviceSyncState;
  /** Exact time, plus the hint for a stale device. Undefined before the first sync. */
  tooltip: string | undefined;
}

/** Builds the "Last synced" text and tooltip for a device row. */
export function useCardDavSyncLabels(): (device: CarddavDevice) => CardDavSyncLabel {
  const t = useSettingsPageTranslations("CardDav");
  const tApiKeys = useSettingsPageTranslations("ApiKeys");
  const formatter = useDateFormatter();

  return (device) => {
    const state = getDeviceSyncState(device.lastSyncedAt);
    if (!device.lastSyncedAt) {
      return { label: t("WaitingForFirstSync"), state, tooltip: undefined };
    }

    const syncedAt = new Date(device.lastSyncedAt);
    const time = formatRelativeTime(syncedAt, formatter, tApiKeys("LessThanMinuteAgo"));
    const exact = formatter.formatDateTime(syncedAt);

    return {
      label: t("LastSynced", { time }),
      state,
      tooltip: state === "stale" ? `${exact}. ${t("StaleTooltip")}` : exact,
    };
  };
}
