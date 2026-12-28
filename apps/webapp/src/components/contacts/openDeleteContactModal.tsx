"use client";

import { errorNotificationTemplate, ModalTitle } from "@bondery/mantine-next";
import { Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { IconAlertCircle, IconTrash } from "@tabler/icons-react";
import { captureEvent } from "@/lib/analytics/client";
import { useCommonTranslations, usePeoplePageTranslations } from "@/lib/i18n/generated/hooks";
import { createModalId } from "@/lib/modals";
import { useDeleteContactsMutation } from "@/lib/query/hooks/useContactMutations";
import { StandardConfirmModalBody } from "../modals/StandardConfirmModalBody";

interface OpenDeleteContactModalParams {
  contactId: string;
  contactName: string;
  onDeleted?: () => Promise<void> | void;
}

interface DeleteContactModalTitleProps {
  contactName: string;
}

function DeleteContactModalTitle({ contactName }: DeleteContactModalTitleProps) {
  const t = usePeoplePageTranslations("DeleteContact");

  return (
    <ModalTitle
      icon={<IconAlertCircle size={24} />}
      isDangerous={true}
      text={t("Title", { name: contactName })}
    />
  );
}

interface DeleteContactModalBodyProps extends OpenDeleteContactModalParams {
  modalId: string;
}

function DeleteContactModalBody({
  modalId,
  contactId,
  contactName,
  onDeleted,
}: DeleteContactModalBodyProps) {
  const t = usePeoplePageTranslations("DeleteContact");
  const tCommon = useCommonTranslations();
  const deleteContactsMutation = useDeleteContactsMutation();

  return (
    <StandardConfirmModalBody
      cancelLabel={tCommon("confirm.noCancel")}
      confirmColor="red"
      confirmLabel={tCommon("confirm.yesDelete")}
      confirmLeftSection={<IconTrash size={16} />}
      message={<Text size="sm">{t("Message", { name: contactName })}</Text>}
      modalId={modalId}
      onConfirm={async () => {
        try {
          await deleteContactsMutation.mutateAsync([contactId]);

          captureEvent("contacts:contact_delete");

          await onDeleted?.();
        } catch {
          notifications.show(
            errorNotificationTemplate({
              description: tCommon("feedback.tryAgain"),
              title: t("CouldNotDelete", { name: contactName }),
            }),
          );
        }
      }}
    />
  );
}

export function openDeleteContactModal({
  contactId,
  contactName,
  onDeleted,
}: OpenDeleteContactModalParams) {
  const modalId = createModalId("delete-contact");

  modals.open({
    children: (
      <DeleteContactModalBody
        contactId={contactId}
        contactName={contactName}
        modalId={modalId}
        onDeleted={onDeleted}
      />
    ),
    modalId,
    title: <DeleteContactModalTitle contactName={contactName} />,
  });
}
