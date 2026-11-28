// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync and controlled local state for React Compiler
"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { ActionIconButton, BrandMark, errorNotificationTemplate } from "@bondery/mantine-next";
import { CARDDAV_LIMITS, type CarddavDevice } from "@bondery/schemas";
import { Anchor, Button, CardSection, Group, Stack, Text, Tooltip } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconAddressBook, IconKey, IconPlugConnectedX, IconRefresh } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { InlineEditableInput } from "@/app/(app)/app/(shell)/person/[personId]/components/info/InlineEditableInput";
import { ensureFreshIdentity } from "@/lib/auth/reconfirm";
import { type ClientFamilyKind, getClientFamilyKind } from "@/lib/carddav/deviceStatus";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import {
  useCarddavQuery,
  useDeleteCarddavDeviceMutation,
  useDisconnectAllCarddavMutation,
  useRenameCarddavDeviceMutation,
  useResumeCarddavDeviceMutation,
} from "@/lib/query/hooks/useCarddav";
import { openDisconnectCardDavConfirm, openRemoveCardDavDeviceConfirm } from "../../cardDavActions";
import { useCardDavSyncLabels } from "../../hooks/useCardDavSyncLabels";
import { SETTINGS_CARDDAV_SECTION_ID } from "../../settingsSectionIds";
import { openCardDavModal } from "../modals/openCardDavModal";
import { SettingsCredentialCard } from "./SettingsCredentialCard";
import { SettingsSection } from "./SettingsSection";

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

/**
 * The connected CardDAV devices. Hidden when the deployment has CardDAV off and when the
 * account has no device, because the Apps tile is then the only entry point.
 */
export function CardDavDevicesSection() {
  const t = useSettingsPageTranslations("CardDav");
  const tCommon = useCommonTranslations();
  const { data: carddav } = useCarddavQuery();
  const deleteMutation = useDeleteCarddavDeviceMutation();
  const disconnectMutation = useDisconnectAllCarddavMutation();
  const resumeMutation = useResumeCarddavDeviceMutation();

  if (!carddav?.enabled || carddav.devices.length === 0) {
    return null;
  }

  const handleRotate = async (device: CarddavDevice) => {
    const stepped = await ensureFreshIdentity({
      purpose: "rotate_carddav_device",
      targetId: device.id,
    });
    if (stepped === "fresh") {
      openCardDavModal({ rotateDevice: { id: device.id, name: device.name } });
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
    <SettingsSection
      helpDoc="bondery.carddav.manage-devices"
      helpLabel={t("DocsHelpLabel")}
      icon={<IconKey size={20} stroke={1.5} />}
      id={SETTINGS_CARDDAV_SECTION_ID}
      title={t("SectionTitle")}
    >
      <CardSection inheritPadding py="md">
        <Stack gap="md">
          <Text c="dimmed" size="sm">
            {t("SectionDescription")}
          </Text>
          <Stack gap="sm">
            {carddav.devices.map((device) => (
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
      </CardSection>
    </SettingsSection>
  );
}
