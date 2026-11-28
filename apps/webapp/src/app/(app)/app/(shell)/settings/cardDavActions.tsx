"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { errorNotificationTemplate, ModalTitle } from "@bondery/mantine-next";
import type { TranslateFn } from "@bondery/translations";
import { Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconAlertCircle, IconPlugConnectedX, IconTrash } from "@tabler/icons-react";
import { openStandardConfirmModal } from "@/components/modals/openStandardConfirmModal";
import { mintStepUpNonce } from "@/lib/api/domains/step-up";

type CardDavTranslate = TranslateFn<"SettingsPage", "CardDav">;
type CommonTranslate = TranslateFn<"common">;

function showStepUpError(error: unknown, tCommon: CommonTranslate): void {
  notifications.show(
    errorNotificationTemplate({
      description: getUserFacingError(error, tCommon),
      title: tCommon("feedback.errorTitle"),
    }),
  );
}

/** Confirm, then mint a step-up token and remove the device. */
export function openRemoveCardDavDeviceConfirm(options: {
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
    confirmLabel: tCommon("confirm.yesDelete"),
    confirmLeftSection: <IconTrash size={16} />,
    message: <Text size="sm">{t("DeleteMessage")}</Text>,
    onConfirm: async () => {
      try {
        const token = await mintStepUpNonce();
        await options.removeDevice(options.id, token);
      } catch (error) {
        showStepUpError(error, tCommon);
      }
    },
    title: (
      <ModalTitle
        icon={<IconAlertCircle size={24} />}
        isDangerous
        text={t("DeleteTitle", { name: options.name })}
      />
    ),
  });
}

/** Confirm, then mint a step-up token and disconnect every device. */
export function openDisconnectCardDavConfirm(options: {
  disconnectAll: (stepUpToken: string) => Promise<void>;
  t: CardDavTranslate;
  tCommon: CommonTranslate;
}): void {
  const { t, tCommon } = options;

  openStandardConfirmModal({
    cancelLabel: tCommon("confirm.noCancel"),
    confirmColor: "red",
    confirmLabel: t("DisconnectConfirm"),
    confirmLeftSection: <IconPlugConnectedX size={16} />,
    message: <Text size="sm">{t("DisconnectMessage")}</Text>,
    onConfirm: async () => {
      try {
        const token = await mintStepUpNonce();
        await options.disconnectAll(token);
      } catch (error) {
        showStepUpError(error, tCommon);
      }
    },
    title: (
      <ModalTitle icon={<IconAlertCircle size={24} />} isDangerous text={t("DisconnectTitle")} />
    ),
  });
}
