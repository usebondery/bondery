"use client";

import { ModalFooter } from "@bondery/mantine-next";
import type { CarddavDevice } from "@bondery/schemas";
import { Group, Loader, Stack, Text, ThemeIcon } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { FIRST_SYNC_POLL_MS, FIRST_SYNC_WAIT_MS, hasSyncedSince } from "@/lib/carddav/deviceStatus";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useCarddavQuery } from "@/lib/query/hooks/useCarddav";

interface CardDavWaitingStepProps {
  /** The device's last sync before this setup. Null for a new device. */
  baseline: string | null;
  deviceId: string;
  deviceName: string;
  onDone: () => void;
}

/**
 * Polls the device list every 5 seconds for up to 10 minutes and shows "Connected" once the
 * device syncs. The polling stops when the step unmounts, which happens when the modal closes.
 * The step never holds the device password.
 */
export function CardDavWaitingStep({
  baseline,
  deviceId,
  deviceName,
  onDone,
}: CardDavWaitingStepProps) {
  const t = useSettingsPageTranslations("CardDav");
  const tApiKeys = useSettingsPageTranslations("ApiKeys");
  const [startedAt] = useState(() => Date.now());
  const [isTimedOut, setIsTimedOut] = useState(false);

  const findDevice = (devices: CarddavDevice[] | undefined) =>
    devices?.find((device) => device.id === deviceId);

  const query = useCarddavQuery({
    refetchInterval: (data) => {
      const isDone = hasSyncedSince(findDevice(data?.devices), baseline);
      const isExpired = Date.now() - startedAt >= FIRST_SYNC_WAIT_MS;
      return isDone || isExpired ? false : FIRST_SYNC_POLL_MS;
    },
  });
  const isConnected = hasSyncedSince(findDevice(query.data?.devices), baseline);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsTimedOut(true), FIRST_SYNC_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (isConnected) {
    return (
      <Stack gap="md">
        <Group gap="sm" wrap="nowrap">
          <ThemeIcon color="green" radius="xl" size="lg" variant="light">
            <IconCheck size={18} />
          </ThemeIcon>
          <div>
            <Text fw={600}>{t("ConnectedTitle")}</Text>
            <Text c="dimmed" size="sm">
              {t("ConnectedDescription", { name: deviceName })}
            </Text>
          </div>
        </Group>
        <ModalFooter actionLabel={tApiKeys("DoneButton")} onAction={onDone} />
      </Stack>
    );
  }

  return (
    <Stack gap="md">
      <Group gap="sm" wrap="nowrap">
        {isTimedOut ? null : <Loader size="sm" />}
        <Text fw={600}>{t("WaitingTitle")}</Text>
      </Group>
      <Text c="dimmed" size="sm">
        {isTimedOut ? t("WaitingTimeout") : t("WaitingDescription")}
      </Text>
      <ModalFooter actionLabel={tApiKeys("DoneButton")} onAction={onDone} />
    </Stack>
  );
}
