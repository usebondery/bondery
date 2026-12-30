"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { BrandMark, errorNotificationTemplate } from "@bondery/mantine-next";
import { CARDDAV_LIMITS, type CarddavDevice } from "@bondery/schemas";
import { Button, Code, Text, Tooltip } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconAddressBook,
  IconPencil,
  IconPlugConnectedX,
  IconPlus,
  IconRefresh,
} from "@tabler/icons-react";
import { ensureFreshIdentity } from "@/lib/auth/reconfirm";
import { type ClientFamilyKind, getClientFamilyKind } from "@/lib/carddav/deviceStatus";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { SETTINGS_CARDDAV_ID } from "@/lib/navigation/settingsSections";
import {
  useCarddavQuery,
  useDeleteCarddavDeviceMutation,
  useRenameCarddavDeviceMutation,
  useResumeCarddavDeviceMutation,
} from "@/lib/query/hooks/useCarddav";
import { openDisconnectCardDavDeviceConfirm } from "../../cardDavActions";
import { useCardDavSyncLabels } from "../../hooks/useCardDavSyncLabels";
import { ConnectionRow } from "../layout/ConnectionRow";
import { SettingsBlock, SettingsGroup } from "../layout/SettingsGroup";
import { openCardDavModal } from "../modals/openCardDavModal";
import { openRenameModal } from "../modals/openRenameModal";
import { CONNECTION_ICON_PX, ROW_ACTION_ICON_SIZE } from "./ConnectionIconImg";

function ClientMark({ kind }: { kind: ClientFamilyKind }) {
  switch (kind) {
    case "apple":
      return <BrandMark name="apple" size={CONNECTION_ICON_PX} />;
    case "android":
      return <BrandMark name="android" size={CONNECTION_ICON_PX} />;
    case "thunderbird":
      return <BrandMark name="thunderbird" size={CONNECTION_ICON_PX} />;
    default:
      return <IconAddressBook size={CONNECTION_ICON_PX} stroke={1.5} />;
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

interface DeviceRowProps {
  device: CarddavDevice;
  onDisconnect: () => void;
  onResume: () => void;
  onRotate: () => void;
}

function DeviceRow({ device, onDisconnect, onResume, onRotate }: DeviceRowProps) {
  const t = useSettingsPageTranslations("CardDav");
  const tApiKeys = useSettingsPageTranslations("ApiKeys");
  const tConnections = useSettingsPageTranslations("Connections");
  const syncLabel = useCardDavSyncLabels();
  const clientLabel = useClientLabel();
  const renameMutation = useRenameCarddavDeviceMutation();

  const rename = async (name: string) => {
    try {
      await renameMutation.mutateAsync({ id: device.id, name });
      return true;
    } catch {
      notifications.show(
        errorNotificationTemplate({
          description: tApiKeys("EditErrorDescription"),
          title: t("EditErrorTitle"),
        }),
      );
      return false;
    }
  };

  const kind = getClientFamilyKind(device.clientFamily);
  const sync = syncLabel(device);
  const isPaused = Boolean(device.pausedAt);

  return (
    <ConnectionRow
      actions={[
        {
          icon: <IconPencil size={ROW_ACTION_ICON_SIZE} />,
          key: "rename",
          label: tConnections("Rename"),
          onClick: () =>
            openRenameModal({
              fieldLabel: t("NameField"),
              maxLength: CARDDAV_LIMITS.deviceNameMaxLength,
              name: device.name,
              onRename: rename,
              title: tConnections("Rename"),
            }),
        },
        {
          icon: <IconRefresh size={ROW_ACTION_ICON_SIZE} />,
          key: "rotate",
          label: t("RotateTooltip"),
          onClick: onRotate,
        },
        {
          color: "red",
          icon: <IconPlugConnectedX size={ROW_ACTION_ICON_SIZE} />,
          key: "disconnect",
          label: t("DisconnectDeviceAction"),
          onClick: onDisconnect,
        },
      ]}
      control={
        isPaused ? (
          <Button onClick={onResume} size="xs" style={{ flexShrink: 0 }} variant="default">
            {t("ResumeButton")}
          </Button>
        ) : null
      }
      detail={isPaused ? t("PausedLabel") : sync.label}
      detailColor={isPaused || sync.state === "stale" ? "orange" : "dimmed"}
      detailTooltip={isPaused ? t("PausedTooltip") : sync.tooltip}
      icon={<ClientMark kind={kind} />}
      iconTooltip={clientLabel(kind)}
      menuDescription={<Code>{device.keyStart}</Code>}
      name={device.name}
    />
  );
}

/**
 * Phones and computers that sync over CardDAV. It renders only when this deployment offers CardDAV,
 * which the API reports in `GET /me/carddav`. The Add button opens the setup dialog.
 */
export function SyncedDevicesBlock() {
  const t = useSettingsPageTranslations("CardDav");
  const tCommon = useCommonTranslations();
  const carddav = useCarddavQuery().data;
  const deleteMutation = useDeleteCarddavDeviceMutation();
  const resumeMutation = useResumeCarddavDeviceMutation();

  if (!carddav?.enabled) {
    return null;
  }

  const { devices, maxDevices } = carddav;
  const atLimit = devices.length >= maxDevices;

  const handleRotate = async (device: CarddavDevice) => {
    const stepped = await ensureFreshIdentity({
      purpose: "rotate_carddav_device",
      targetId: device.id,
    });
    if (stepped === "fresh") {
      openCardDavModal({ rotateDevice: { id: device.id, name: device.name } });
    }
  };

  const handleDisconnect = async (device: CarddavDevice) => {
    const stepped = await ensureFreshIdentity({
      purpose: "revoke_carddav_device",
      targetId: device.id,
    });
    if (stepped !== "fresh") {
      return;
    }
    openDisconnectCardDavDeviceConfirm({
      id: device.id,
      name: device.name,
      removeDevice: (id, stepUpToken) => deleteMutation.mutateAsync({ id, stepUpToken }),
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
          title: t("CouldNotResume"),
        }),
      );
    }
  };

  return (
    <SettingsGroup
      action={
        <Tooltip disabled={!atLimit} label={t("LimitReached", { count: maxDevices })}>
          <span>
            <Button
              disabled={atLimit}
              leftSection={<IconPlus size={16} />}
              onClick={() => openCardDavModal()}
              size="sm"
              variant="outline"
            >
              {t("AddDeviceButton")}
            </Button>
          </span>
        </Tooltip>
      }
      description={t("SectionDescription")}
      id={SETTINGS_CARDDAV_ID}
      title={t("SectionTitle")}
    >
      {devices.length > 0 ? (
        devices.map((device) => (
          <DeviceRow
            device={device}
            key={device.id}
            onDisconnect={() => detachPromise(handleDisconnect(device))}
            onResume={() => detachPromise(handleResume(device))}
            onRotate={() => detachPromise(handleRotate(device))}
          />
        ))
      ) : (
        <SettingsBlock>
          <Text c="dimmed" size="sm">
            {t("EmptyTitle")}
          </Text>
        </SettingsBlock>
      )}
    </SettingsGroup>
  );
}
