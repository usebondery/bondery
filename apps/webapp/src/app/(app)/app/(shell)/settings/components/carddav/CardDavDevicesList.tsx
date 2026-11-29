// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync and controlled local state for React Compiler
"use client";

import { docHref } from "@bondery/helpers";
import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { ActionIconButton, BrandMark, errorNotificationTemplate } from "@bondery/mantine-next";
import { CARDDAV_LIMITS, type CarddavDevice } from "@bondery/schemas";
import { Anchor, Button, Group, Stack, Text, Tooltip } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconAddressBook, IconPlugConnectedX, IconRefresh } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { InlineEditableInput } from "@/app/(app)/app/(shell)/person/[personId]/components/info/InlineEditableInput";
import { ensureFreshIdentity } from "@/lib/auth/reconfirm";
import { type ClientFamilyKind, getClientFamilyKind } from "@/lib/carddav/deviceStatus";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import {
  useDeleteCarddavDeviceMutation,
  useDisconnectAllCarddavMutation,
  useRenameCarddavDeviceMutation,
  useResumeCarddavDeviceMutation,
} from "@/lib/query/hooks/useCarddav";
import { openDisconnectCardDavConfirm, openRemoveCardDavDeviceConfirm } from "../../cardDavActions";
import { useCardDavSyncLabels } from "../../hooks/useCardDavSyncLabels";
import { SettingsCredentialCard } from "../cards/SettingsCredentialCard";

const KEY_START_COLUMN_WIDTH = 96;

function ClientMark({ kind }: { kind: ClientFamilyKind }) {
  switch (kind) {
    case "apple":
      return <BrandMark name="apple" size={18} />;
    case "android":
      return <BrandMark name="android" size={18} />;
    case "thunderbird":
      return <BrandMark name="thunderbird" size={18} />;
    default:
      return <IconAddressBook />;
  }
}

function useClientLabel(): (kind: ClientFamilyKind) => string {
  const t = useSettingsPageTranslations("CardDav");

  return (kind) => {
    switch (kind) {
      case "apple":
        return t("ClientIos");
      case "android":
        return "DAVx⁵";
      case "thunderbird":
        return "Thunderbird";
      case "other":
        return t("ClientOther");
      default:
        return t("ClientUnknown");
    }
  };
}

interface CardDavDeviceRowProps {
  device: CarddavDevice;
  onRemove: () => void;
  onResume: () => void;
  onRotate: () => void;
}

function CardDavDeviceRow({ device, onRemove, onResume, onRotate }: CardDavDeviceRowProps) {
  const t = useSettingsPageTranslations("CardDav");
  const tApiKeys = useSettingsPageTranslations("ApiKeys");
  const syncLabel = useCardDavSyncLabels();
  const clientLabel = useClientLabel();
  const renameMutation = useRenameCarddavDeviceMutation();
  const [name, setName] = useState(device.name);
  const [isSaving, setIsSaving] = useState(false);
  const persistedNameRef = useRef(device.name);
  const persistName = (next: string) => {
    persistedNameRef.current = next;
  };

  useEffect(() => {
    setName(device.name);
    persistedNameRef.current = device.name;
  }, [device.name]);

  const saveName = async () => {
    const trimmed = name.trim();
    if (!trimmed || trimmed === persistedNameRef.current) {
      setName(persistedNameRef.current);
      return;
    }

    setIsSaving(true);
    try {
      await renameMutation.mutateAsync({ id: device.id, name: trimmed });
      persistName(trimmed);
      setName(trimmed);
    } catch {
      setName(persistedNameRef.current);
      notifications.show(
        errorNotificationTemplate({
          description: tApiKeys("EditErrorDescription"),
          title: t("EditErrorTitle"),
        }),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const kind = getClientFamilyKind(device.clientFamily);
  const sync = syncLabel(device);

  return (
    <SettingsCredentialCard
      deleteAriaLabel={t("RevokeTooltip")}
      deleteTooltip={t("RevokeTooltip")}
      icon={<ClientMark kind={kind} />}
      iconTooltip={clientLabel(kind)}
      label={
        <Stack gap={2}>
          <InlineEditableInput
            aria-label={t("NameField")}
            isSaving={isSaving}
            maxLength={CARDDAV_LIMITS.deviceNameMaxLength}
            onBlur={() => detachPromise(saveName())}
            onChange={setName}
            size="sm"
            style={{ width: "100%" }}
            value={name}
          />
          {device.pausedAt ? (
            <Group gap="xs" wrap="nowrap">
              <Tooltip label={t("PausedTooltip")}>
                <Text c="orange" size="xs">
                  {t("PausedLabel")}
                </Text>
              </Tooltip>
              <Anchor component="button" onClick={onResume} size="xs" type="button">
                {t("ResumeButton")}
              </Anchor>
            </Group>
          ) : null}
        </Stack>
      }
      lastUsedColor={sync.state === "stale" ? "orange" : "dimmed"}
      lastUsedLabel={sync.label}
      lastUsedTooltip={sync.tooltip}
      onDelete={onRemove}
    >
      <Text
        c="dimmed"
        ff="monospace"
        size="xs"
        style={{ flexShrink: 0 }}
        truncate
        w={KEY_START_COLUMN_WIDTH}
      >
        {device.keyStart}
      </Text>
      <Tooltip label={t("RotateTooltip")}>
        <ActionIconButton
          aria-label={t("RotateTooltip")}
          icon={<IconRefresh />}
          onClick={onRotate}
          size="sm"
          style={{ flexShrink: 0 }}
          variant="subtle"
        />
      </Tooltip>
    </SettingsCredentialCard>
  );
}

interface CardDavDevicesListProps {
  devices: CarddavDevice[];
  /** Called after the identity check. The modal then shows its rotate step for the device. */
  onRotate: (device: CarddavDevice) => void;
}

/**
 * The connected devices inside the CardDAV modal: rename, rotate the password, remove, resume a
 * paused device, and disconnect all. Remove and disconnect confirm in a modal on top of this one.
 * Renders nothing for an account without devices.
 */
export function CardDavDevicesList({ devices, onRotate }: CardDavDevicesListProps) {
  const t = useSettingsPageTranslations("CardDav");
  const tCommon = useCommonTranslations();
  const deleteMutation = useDeleteCarddavDeviceMutation();
  const disconnectMutation = useDisconnectAllCarddavMutation();
  const resumeMutation = useResumeCarddavDeviceMutation();

  if (devices.length === 0) {
    return null;
  }

  const handleRotate = async (device: CarddavDevice) => {
    const stepped = await ensureFreshIdentity({
      purpose: "rotate_carddav_device",
      targetId: device.id,
    });
    if (stepped === "fresh") {
      onRotate(device);
    }
  };

  const handleRemove = async (device: CarddavDevice) => {
    const stepped = await ensureFreshIdentity({
      purpose: "revoke_carddav_device",
      targetId: device.id,
    });
    if (stepped !== "fresh") {
      return;
    }
    openRemoveCardDavDeviceConfirm({
      id: device.id,
      name: device.name,
      removeDevice: (id, stepUpToken) => deleteMutation.mutateAsync({ id, stepUpToken }),
      t,
      tCommon,
    });
  };

  const handleDisconnectAll = async () => {
    const stepped = await ensureFreshIdentity({ purpose: "disconnect_carddav" });
    if (stepped !== "fresh") {
      return;
    }
    openDisconnectCardDavConfirm({
      disconnectAll: (stepUpToken) => disconnectMutation.mutateAsync(stepUpToken),
      t,
      tCommon,
    });
  };

  const handleResume = async (device: CarddavDevice) => {
    try {
      await resumeMutation.mutateAsync(device.id);
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: tCommon("feedback.errorTitle"),
        }),
      );
    }
  };

  return (
    <Stack gap="sm">
      <Stack gap={2}>
        <Text fw={600} size="sm">
          {t("DevicesLabel")}
        </Text>
        <Text c="dimmed" size="sm">
          {t("SectionDescription")}{" "}
          <Anchor
            href={docHref("bondery.carddav.manage-devices")}
            rel="noopener noreferrer"
            size="sm"
            target="_blank"
          >
            {t("DocsHelpLabel")}
          </Anchor>
        </Text>
      </Stack>
      <Stack gap="sm">
        {devices.map((device) => (
          <CardDavDeviceRow
            device={device}
            key={device.id}
            onRemove={() => detachPromise(handleRemove(device))}
            onResume={() => detachPromise(handleResume(device))}
            onRotate={() => detachPromise(handleRotate(device))}
          />
        ))}
      </Stack>
      <Group justify="flex-end">
        <Button
          color="red"
          leftSection={<IconPlugConnectedX size={16} />}
          onClick={() => detachPromise(handleDisconnectAll())}
          size="sm"
          variant="subtle"
        >
          {t("DisconnectAllButton")}
        </Button>
      </Group>
    </Stack>
  );
}
