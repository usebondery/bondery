"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { errorNotificationTemplate, ModalTitle } from "@bondery/mantine-next";
import type { TranslateFn } from "@bondery/translations";
import { Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconAlertCircle, IconPlugConnectedX } from "@tabler/icons-react";
import { openStandardConfirmModal } from "@/components/modals/openStandardConfirmModal";
import { mintStepUpNonce } from "@/lib/api/domains/step-up";

type CardDavTranslate = TranslateFn<"SettingsPage", "CardDav">;
type CommonTranslate = TranslateFn<"common">;

function showStepUpError(error: unknown, t: CardDavTranslate, tCommon: CommonTranslate): void {
  notifications.show(
    errorNotificationTemplate({
      description: getUserFacingError(error, tCommon),
      title: t("CouldNotDisconnect"),
    }),
  );
}

/** Confirm, then mint a step-up token and disconnect the device. */
export function openDisconnectCardDavDeviceConfirm(options: {
  id: string;
  name: string;
  removeDevice: (id: string, stepUpToken: string) => Promise<void>;
  t: CardDavTranslate;
  tCommon: CommonTranslate;
}): void {
  const { t, tCommon } = options;

  openStandardConfirmModal({
    cancelLabel: tCommon("confirm.noCancel"),
    confirmColor: "red",
    confirmLabel: t("DisconnectDeviceConfirm"),
    confirmLeftSection: <IconPlugConnectedX size={16} />,
    message: <Text size="sm">{t("DeleteMessage")}</Text>,
    onConfirm: async () => {
      try {
        const token = await mintStepUpNonce();
        await options.removeDevice(options.id, token);
      } catch (error) {
        showStepUpError(error, t, tCommon);
      }
    },
    title: (
      <ModalTitle
        icon={<IconAlertCircle size={24} />}
        isDangerous
        text={t("DisconnectDeviceTitle", { name: options.name })}
      />
    ),
  });
}
