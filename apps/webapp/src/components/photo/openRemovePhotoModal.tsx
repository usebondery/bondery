"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { errorNotificationTemplate, ModalTitle } from "@bondery/mantine-next";
import { Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { IconTrash } from "@tabler/icons-react";
import { StandardConfirmModalBody } from "@/components/modals/StandardConfirmModalBody";
import {
  useCommonTranslations,
  useContactPhotoUploadTranslations,
} from "@/lib/i18n/generated/hooks";
import { createModalId } from "@/lib/modals";

interface OpenRemovePhotoModalOptions {
  onRemove: () => Promise<void>;
}

function RemovePhotoModalTitle() {
  const t = useContactPhotoUploadTranslations();
  return <ModalTitle icon={<IconTrash size={24} />} isDangerous={true} text={t("RemoveTitle")} />;
}

function RemovePhotoModalBody({
  modalId,
  onRemove,
}: OpenRemovePhotoModalOptions & { modalId: string }) {
  const t = useContactPhotoUploadTranslations();
  const tCommon = useCommonTranslations();

  return (
    <StandardConfirmModalBody
      cancelLabel={tCommon("actions.cancel")}
      confirmColor="red"
      confirmLabel={t("RemoveConfirm")}
      message={<Text size="sm">{t("RemoveMessage")}</Text>}
      modalId={modalId}
      onConfirm={async () => {
        try {
          await onRemove();
        } catch (error) {
          notifications.show(
            errorNotificationTemplate({
              description: getUserFacingError(error, tCommon),
              title: t("CouldNotRemove"),
            }),
          );
        }
      }}
    />
  );
}

/** Asks before a photo is removed, because the removal cannot be undone. */
export function openRemovePhotoModal({ onRemove }: OpenRemovePhotoModalOptions) {
  const modalId = createModalId("remove-photo");

  modals.open({
    children: <RemovePhotoModalBody modalId={modalId} onRemove={onRemove} />,
    modalId,
    title: <RemovePhotoModalTitle />,
  });
}
