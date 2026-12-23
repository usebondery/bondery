"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { ModalTitle } from "@bondery/mantine-next";
import type { BridgeRunListItem, BridgeRunStatus, BridgeTrigger } from "@bondery/schemas/bridge";
import { Button, Center, Loader, Stack, Table, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconHistory } from "@tabler/icons-react";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useDateFormatter } from "@/lib/i18n/useDateFormatter";
import { createModalId, useModalDismiss } from "@/lib/modals";
import { useBridgeRunHistoryQuery } from "@/lib/query/hooks/useSyncDevices";

function SyncHistoryTitle({ name }: { name: string }) {
  const t = useSettingsPageTranslations("DataManagement.Sync");
  return (
    <ModalTitle icon={<IconHistory size={22} />} text={t("HistoryTitle", { computer: name })} />
  );
}

function resultLabel(
  status: BridgeRunStatus,
  t: ReturnType<typeof useSettingsPageTranslations>,
): string {
  switch (status) {
    case "abandoned":
      return t("ResultAbandoned");
    case "auth_required":
      return t("ResultSignIn");
    case "failed":
      return t("ResultFailed");
    case "ok":
      return t("ResultDone");
    case "partial":
      return t("ResultPartial");
    case "running":
      return t("ResultRunning");
    case "throttled":
      return t("ResultSlowed");
    default: {
      const unreachable: never = status;
      return unreachable;
    }
  }
}

function triggerLabel(
  trigger: BridgeTrigger,
  t: ReturnType<typeof useSettingsPageTranslations>,
): string {
  switch (trigger) {
    case "catch_up":
      return t("TriggerWake");
    case "manual":
      return t("TriggerNow");
    case "schedule":
      return t("TriggerDaily");
    default: {
      const unreachable: never = trigger;
      return unreachable;
    }
  }
}

function SyncHistoryBody({ deviceId, modalId }: { deviceId: string; modalId: string }) {
  const t = useSettingsPageTranslations("DataManagement.Sync");
  const tCommon = useCommonTranslations();
  const formatter = useDateFormatter();
  const query = useBridgeRunHistoryQuery(deviceId);
  useModalDismiss(modalId, false);

  if (query.isPending) {
    return (
      <Center mih={160}>
        <Loader size="sm" />
      </Center>
    );
  }

  if (query.isError && !query.data) {
    return (
      <Stack gap="sm">
        <Text size="sm">{getUserFacingError(query.error, tCommon)}</Text>
        <Button
          onClick={() => {
            detachPromise(query.refetch());
          }}
          variant="light"
        >
          {tCommon("actions.retry")}
        </Button>
      </Stack>
    );
  }

  const runs = query.data?.pages.flatMap((page) => page.runs) ?? [];
  if (runs.length === 0) {
    return (
      <Text c="dimmed" size="sm">
        {t("HistoryEmpty")}
      </Text>
    );
  }

  return (
    <Stack gap="sm">
      <Table data-testid="sync-history" horizontalSpacing="sm" verticalSpacing="xs">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{t("ColumnDate")}</Table.Th>
            <Table.Th>{t("ColumnResult")}</Table.Th>
            <Table.Th>{t("ColumnAdded")}</Table.Th>
            <Table.Th>{t("ColumnProfiles")}</Table.Th>
            <Table.Th>{t("ColumnFailed")}</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {runs.map((run) => (
            <HistoryRow formatter={formatter} key={run.id} run={run} t={t} />
          ))}
        </Table.Tbody>
      </Table>
      {query.isError ? (
        <Text c="red" size="sm">
          {t("HistoryError")}
        </Text>
      ) : null}
      {query.hasNextPage ? (
        <Button
          data-testid="sync-history-more"
          loading={query.isFetchingNextPage}
          onClick={() => {
            detachPromise(query.fetchNextPage());
          }}
          variant="subtle"
        >
          {t("LoadMore")}
        </Button>
      ) : null}
    </Stack>
  );
}

function HistoryRow({
  formatter,
  run,
  t,
}: {
  formatter: ReturnType<typeof useDateFormatter>;
  run: BridgeRunListItem;
  t: ReturnType<typeof useSettingsPageTranslations>;
}) {
  return (
    <Table.Tr data-testid="sync-history-row">
      <Table.Td>
        <Text size="sm">{formatter.formatDateTime(new Date(run.startedAt))}</Text>
        <Text c="dimmed" size="xs">
          {triggerLabel(run.trigger, t)}
        </Text>
      </Table.Td>
      <Table.Td>{resultLabel(run.status, t)}</Table.Td>
      <Table.Td>{formatter.number(run.imported)}</Table.Td>
      <Table.Td>{formatter.number(run.enriched)}</Table.Td>
      <Table.Td>{formatter.number(run.failed)}</Table.Td>
    </Table.Tr>
  );
}

export function openSyncHistoryModal(device: { id: string; name: string }): void {
  const modalId = createModalId("sync-history");
  modals.open({
    children: <SyncHistoryBody deviceId={device.id} modalId={modalId} />,
    modalId,
    size: "lg",
    title: <SyncHistoryTitle name={device.name} />,
  });
}
