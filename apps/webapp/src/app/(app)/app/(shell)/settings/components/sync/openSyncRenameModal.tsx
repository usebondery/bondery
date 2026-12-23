"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate, ModalFooter, ModalTitle } from "@bondery/mantine-next";
import { BRIDGE_DEVICE_NAME_MAX_LENGTH } from "@bondery/schemas/bridge";
import { Stack, TextInput } from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { IconPencil } from "@tabler/icons-react";
import { useState } from "react";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { createModalId, useModalDismiss } from "@/lib/modals";
import { useRenameBridgeDeviceMutation } from "@/lib/query/hooks/useSyncDevices";

function SyncRenameTitle({ name }: { name: string }) {
  const t = useSettingsPageTranslations("DataManagement.Sync");
  return <ModalTitle icon={<IconPencil size={22} />} text={t("RenameTitle", { computer: name })} />;
}

function SyncRenameBody({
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
  const rename = useRenameBridgeDeviceMutation();
  const { closeModal } = useModalDismiss(modalId, rename.isPending);
  const [value, setValue] = useState(name);
  const trimmed = value.trim();

  return (
    <Stack gap="md">
      <TextInput
        autoFocus
        data-autofocus
        disabled={rename.isPending}
        label={t("RenameLabel")}
        maxLength={BRIDGE_DEVICE_NAME_MAX_LENGTH}
        onChange={(event) => setValue(event.currentTarget.value)}
        required
        value={value}
        withAsterisk
      />
      <ModalFooter
        actionDisabled={trimmed.length === 0 || trimmed === name}
        actionLabel={tCommon("actions.save")}
        actionLoading={rename.isPending}
        cancelDisabled={rename.isPending}
        cancelLabel={tCommon("actions.cancel")}
        onAction={() => {
          detachPromise(
            rename.mutateAsync({ deviceId, name: trimmed }).then(
              () => closeModal(),
              (error: unknown) => {
                notifications.show(
                  errorNotificationTemplate({
                    description: getUserFacingError(error, tCommon),
                    title: tCommon("actions.save"),
                  }),
                );
              },
            ),
          );
        }}
        onCancel={closeModal}
      />
    </Stack>
  );
}

export function openSyncRenameModal(device: { id: string; name: string }): void {
  const modalId = createModalId("sync-rename");
  modals.open({
    children: <SyncRenameBody deviceId={device.id} modalId={modalId} name={device.name} />,
    modalId,
    title: <SyncRenameTitle name={device.name} />,
  });
}
