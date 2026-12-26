"use client";

import type { UserDateField } from "@bondery/helpers";
import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { Button, Skeleton, Stack, Text, useMantineTheme } from "@mantine/core";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useDateFormatter } from "@/lib/i18n/useDateFormatter";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";
import {
  useBridgeDevicesQuery,
  useBridgeManifestQuery,
  useBridgeRunsMonthQuery,
} from "@/lib/query/hooks/useSyncDevices";
import { SyncDeviceRow } from "../sync/SyncDeviceRow";
import { SyncDownloadBlock } from "../sync/SyncDownloadBlock";
import {
  displayServerAddress,
  isHostedBonderyOrigin,
  syncSummary,
} from "../sync/sync-presentation";
import { useSyncDesktopClient, useSyncNow } from "../sync/useSyncClient";

function sameMonth(
  iso: string,
  now: Date,
  formatDateField: (date: Date, field: UserDateField) => string,
): boolean {
  const date = new Date(iso);
  return (
    formatDateField(date, "yearNumeric") === formatDateField(now, "yearNumeric") &&
    formatDateField(date, "monthLong") === formatDateField(now, "monthLong")
  );
}

export function SyncSection() {
  const t = useSettingsPageTranslations("DataManagement.Sync");
  const tCommon = useCommonTranslations();
  const formatter = useDateFormatter();
  const theme = useMantineTheme();
  const { webappUrl } = useWebappRuntimeConfig();
  const devicesQuery = useBridgeDevicesQuery();
  const manifestQuery = useBridgeManifestQuery();
  const devices = devicesQuery.data;
  const runsQuery = useBridgeRunsMonthQuery((devices?.length ?? 0) > 0);
  const now = useSyncNow();
  const client = useSyncDesktopClient(theme.breakpoints.sm);
  const serverAddress = displayServerAddress(webappUrl);
  const showServerAddress = !isHostedBonderyOrigin(webappUrl);

  const summary = devices && devices.length > 0 && now ? syncSummary(devices, now) : null;
  let addedThisMonth = 0;
  if (now) {
    for (const run of runsQuery.data?.runs ?? []) {
      if (run.status !== "ok" && run.status !== "partial") {
        continue;
      }
      if (!sameMonth(run.startedAt, now, formatter.formatDateField)) {
        continue;
      }
      addedThisMonth += run.imported;
    }
  }

  return (
    <Stack data-testid="sync-section" gap="sm">
      <div>
        <Text fw={500} size="sm">
          {t("SectionTitle")}
        </Text>
        <Text c="dimmed" size="xs">
          {t("Description")}
        </Text>
      </div>

      {devicesQuery.isPending ? (
        <Stack gap="xs">
          <Skeleton height={14} radius="sm" width="70%" />
          <Skeleton height={48} radius="sm" />
        </Stack>
      ) : null}

      {devicesQuery.isError ? (
        <Stack gap="xs">
          <Text size="sm">{t("LoadError")}</Text>
          <Text c="dimmed" size="sm">
            {getUserFacingError(devicesQuery.error, tCommon)}
          </Text>
          <Button
            onClick={() => {
              detachPromise(devicesQuery.refetch());
            }}
            variant="light"
          >
            {tCommon("actions.retry")}
          </Button>
        </Stack>
      ) : null}

      {devices && devices.length === 0 ? (
        <Stack data-testid="sync-empty" gap={4}>
          <Text fw={500} size="sm">
            {t("EmptyTitle")}
          </Text>
          <Text c="dimmed" size="sm">
            {t("EmptyDescription")}
          </Text>
        </Stack>
      ) : null}

      {summary ? (
        <Text c={summary.warning ? "orange" : undefined} data-testid="sync-summary" size="sm">
          {summary.kind === "watching"
            ? t("SummaryWatching")
            : t("SummaryLastSynced", {
                computer: summary.computer,
                time: formatter.formatDateTime(new Date(summary.startedAt)),
              })}
          {addedThisMonth > 0 ? ` ${t("SummaryAddedThisMonth", { count: addedThisMonth })}` : null}
        </Text>
      ) : null}

      {devices && devices.length > 0 && now ? (
        <Stack gap="md">
          {devices.map((device) => (
            <SyncDeviceRow
              device={device}
              key={device.id}
              minBridgeVersion={manifestQuery.data?.minBridgeVersion ?? null}
              now={now}
            />
          ))}
        </Stack>
      ) : null}
      {devices && devices.length > 0 && !now ? <Skeleton height={48} radius="sm" /> : null}

      <SyncDownloadBlock
        client={client}
        manifest={manifestQuery.data}
        manifestLoading={manifestQuery.isPending}
        onRetryManifest={() => {
          detachPromise(manifestQuery.refetch());
        }}
        showServerAddress={showServerAddress}
        webappUrl={serverAddress}
      />
    </Stack>
  );
}
