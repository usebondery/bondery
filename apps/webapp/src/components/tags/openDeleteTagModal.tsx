"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { errorNotificationTemplate, ModalTitle } from "@bondery/mantine-next";
import { Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { IconTrash } from "@tabler/icons-react";
import { StandardConfirmModalBody } from "@/components/modals/StandardConfirmModalBody";
import { captureEvent } from "@/lib/analytics/client";
import { useCommonTranslations, useTagsSettingsTranslations } from "@/lib/i18n/generated/hooks";
import { createModalId } from "@/lib/modals";
import { useDeleteTagMutation } from "@/lib/query/hooks/useTags";

interface OpenDeleteTagModalParams {
  label: string;
  tagId: string;
}

interface DeleteTagModalBodyProps extends OpenDeleteTagModalParams {
  modalId: string;
}

function DeleteTagModalTitle() {
  const t = useTagsSettingsTranslations();

  return (
    <ModalTitle
      icon={<IconTrash size={20} stroke={1.5} />}
      isDangerous
      text={t("DeleteConfirmTitle")}
    />
  );
}

function DeleteTagModalBody({ label, modalId, tagId }: DeleteTagModalBodyProps) {
  const t = useTagsSettingsTranslations();
  const tCommon = useCommonTranslations();
  const deleteTagMutation = useDeleteTagMutation();

  return (
    <StandardConfirmModalBody
      cancelLabel={t("CancelButton")}
      confirmColor="red"
      confirmLabel={t("DeleteConfirmButton")}
      message={<Text size="sm">{t("DeleteConfirmMessage", { label })}</Text>}
      modalId={modalId}
      onConfirm={async () => {
        try {
          await deleteTagMutation.mutateAsync(tagId);

          captureEvent("tags:tag_delete");
        } catch (error) {
          notifications.show(
            errorNotificationTemplate({
              description: getUserFacingError(error, tCommon),
              title: t("DeleteErrorTitle"),
            }),
          );
        }
      }}
    />
  );
}

/** Asks for confirmation, then deletes the tag. */
export function openDeleteTagModal({ label, tagId }: OpenDeleteTagModalParams) {
  const modalId = createModalId("delete-tag");

  modals.open({
    centered: true,
    children: <DeleteTagModalBody label={label} modalId={modalId} tagId={tagId} />,
    modalId,
    title: <DeleteTagModalTitle />,
  });
}
