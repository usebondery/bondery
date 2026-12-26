"use client";

import { ActionIconButton } from "@bondery/mantine-next";
import type { BridgeDeviceListItem } from "@bondery/schemas/bridge";
import { Badge, Group, Menu, Stack, Text, Tooltip } from "@mantine/core";
import {
  IconBrandApple,
  IconBrandWindows,
  IconDotsVertical,
  IconHistory,
  IconLogout,
  IconPencil,
} from "@tabler/icons-react";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useDateFormatter } from "@/lib/i18n/useDateFormatter";
import { openSyncHistoryModal } from "./openSyncHistoryModal";
import { openSyncRenameModal } from "./openSyncRenameModal";
import { openSyncSignOutModal } from "./openSyncSignOutModal";
import { linkedInConnector, type SyncBadge, syncBadge } from "./sync-presentation";

function badgeLabel(
  badge: SyncBadge,
  date: string,
  t: ReturnType<typeof useSettingsPageTranslations>,
): string | null {
  switch (badge) {
    case "needs_check_in":
      return t("BadgeNeedsCheckIn");
    case "needs_sign_in":
      return t("BadgeNeedsSignIn");
    case "none":
      return null;
    case "not_connected":
      return t("BadgeNotConnected");
    case "not_seen":
      return t("NotSeenSince", { date });
    case "paused":
      return t("BadgePaused");
    case "signed_out":
      return t("BadgeSignedOut");
    case "slowed":
      return t("BadgeSlowed");
    case "stopped":
      return t("BadgeStopped");
    case "synced_elsewhere":
      return t("BadgeSyncedElsewhere");
    case "syncing":
      return t("BadgeSyncing");
    case "update_needed":
      return t("BadgeUpdateNeeded");
    case "working":
      return t("BadgeWorking");
    default: {
      const unreachable: never = badge;
      return unreachable;
    }
  }
}

function badgeColor(badge: SyncBadge) {
  switch (badge) {
    case "needs_check_in":
    case "needs_sign_in":
    case "not_connected":
    case "update_needed":
      return "orange";
    case "stopped":
      return "red";
    case "slowed":
      return "yellow";
    case "syncing":
    case "synced_elsewhere":
      return "blue";
    case "working":
      return "teal";
    default:
      return "gray";
  }
}

export function SyncDeviceRow({
  device,
  minBridgeVersion,
  now,
}: {
  device: BridgeDeviceListItem;
  minBridgeVersion: string | null;
  now: Date;
}) {
  const t = useSettingsPageTranslations("DataManagement.Sync");
  const formatter = useDateFormatter();
  const connector = linkedInConnector(device);
  const badge = syncBadge({
    appVersion: device.appVersion,
    lastSeenAt: device.lastSeenAt,
    minBridgeVersion,
    now,
    signedOutAt: device.signedOutAt,
    status: connector?.status ?? null,
  });
  const label = badgeLabel(badge, formatter.formatDate(new Date(device.lastSeenAt)), t);
  const muted = badge === "not_seen" || badge === "signed_out";
  const PlatformIcon = device.platform === "windows" ? IconBrandWindows : IconBrandApple;
  const lastRun = device.lastRun
    ? formatter.formatDateTime(new Date(device.lastRun.startedAt))
    : null;
  const nextRun =
    device.signedOutAt || !connector?.nextRunAt
      ? null
      : formatter.formatDateTime(new Date(connector.nextRunAt));

  const badgeNode = label ? (
    <Badge color={badgeColor(badge)} data-testid="sync-badge" variant="light">
      {label}
    </Badge>
  ) : null;

  return (
    <Group
      align="flex-start"
      data-name={device.name}
      data-testid="sync-device"
      justify="space-between"
      style={{ opacity: muted ? 0.72 : undefined }}
      wrap="nowrap"
    >
      <Stack gap={4} style={{ minWidth: 0 }}>
        <Group gap="xs">
          <PlatformIcon aria-hidden size={16} />
          <Text fw={500} size="sm">
            {device.name}
          </Text>
          {badge === "needs_sign_in" && badgeNode ? (
            <Tooltip label={t("SignInHelp", { computer: device.name })}>
              <span>{badgeNode}</span>
            </Tooltip>
          ) : (
            badgeNode
          )}
          {badge === "update_needed" ? (
            <Text c="dimmed" data-testid="sync-version" size="xs">
              {t("Version", { version: device.appVersion })}
            </Text>
          ) : null}
        </Group>
        {device.signedOutAt ? null : (
          <Text c="dimmed" size="xs">
            {t("ActiveAgo", { when: formatter.relativeTime(new Date(device.lastSeenAt), now) })}
          </Text>
        )}
        <Text size="sm">
          {connector?.accountLabel
            ? t("LinkedInNamed", { name: connector.accountLabel })
            : t("LinkedInPlain")}
          {lastRun ? ` · ${t("LastSync", { time: lastRun })}` : null}
          {nextRun ? ` · ${t("NextSync", { time: nextRun })}` : null}
        </Text>
      </Stack>
      <Menu position="bottom-end" withinPortal>
        <Menu.Target>
          <ActionIconButton
            aria-label={t("MenuLabel")}
            data-testid="sync-device-menu"
            icon={<IconDotsVertical size={16} />}
            variant="subtle"
          />
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item
            leftSection={<IconPencil size={14} />}
            onClick={() => openSyncRenameModal({ id: device.id, name: device.name })}
          >
            {t("Rename")}
          </Menu.Item>
          <Menu.Item
            leftSection={<IconHistory size={14} />}
            onClick={() => openSyncHistoryModal({ id: device.id, name: device.name })}
          >
            {t("SyncHistory")}
          </Menu.Item>
          {device.signedOutAt ? null : (
            <Menu.Item
              color="red"
              leftSection={<IconLogout size={14} />}
              onClick={() => openSyncSignOutModal({ id: device.id, name: device.name })}
            >
              {t("SignOutComputer")}
            </Menu.Item>
          )}
        </Menu.Dropdown>
      </Menu>
    </Group>
  );
}
