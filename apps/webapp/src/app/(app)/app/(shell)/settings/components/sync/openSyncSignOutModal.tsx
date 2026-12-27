"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import {
  errorNotificationTemplate,
  ModalTitle,
  successNotificationTemplate,
} from "@bondery/mantine-next";
import { Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { IconLogout } from "@tabler/icons-react";
import { StandardConfirmModalBody } from "@/components/modals/StandardConfirmModalBody";
import { captureBridgeDeviceSignOut } from "@/lib/analytics/bridge";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { createModalId } from "@/lib/modals";
import { useSignOutBridgeDeviceMutation } from "@/lib/query/hooks/useSyncDevices";

function SyncSignOutTitle({ name }: { name: string }) {
  const t = useSettingsPageTranslations("DataManagement.Sync");
  return (
    <ModalTitle
      icon={<IconLogout size={22} />}
      isDangerous
      text={t("SignOutTitle", { computer: name })}
    />
  );
}

function SyncSignOutBody({
  deviceId,
  modalId,
  name,
}: {
  deviceId: string;
  modalId: string;
  name: string;
}) {
  const t = useSettingsPageTranslations("DataManagement.Sync");
  const tCommon = useCommonTranslations();
  const signOut = useSignOutBridgeDeviceMutation();

  return (
    <StandardConfirmModalBody
      cancelLabel={tCommon("actions.cancel")}
      confirmColor="red"
      confirmLabel={t("SignOutConfirm")}
      message={
        <Text data-testid="sync-sign-out-confirm" size="sm">
          {t("SignOutBody")}
        </Text>
      }
      modalId={modalId}
      onConfirm={async () => {
        try {
          await signOut.mutateAsync(deviceId);
          captureBridgeDeviceSignOut();
          notifications.show(
            successNotificationTemplate({
              description: t("SignedOutToast", { computer: name }),
              title: t("SignedOutTitle"),
            }),
          );
        } catch (error) {
          notifications.show(
            errorNotificationTemplate({
              description: getUserFacingError(error, tCommon),
              title: t("SignOutConfirm"),
            }),
          );
          throw error;
        }
      }}
    />
  );
}

export function openSyncSignOutModal(device: { id: string; name: string }): void {
  const modalId = createModalId("sync-sign-out");
  modals.open({
    children: <SyncSignOutBody deviceId={device.id} modalId={modalId} name={device.name} />,
    modalId,
    title: <SyncSignOutTitle name={device.name} />,
  });
}
