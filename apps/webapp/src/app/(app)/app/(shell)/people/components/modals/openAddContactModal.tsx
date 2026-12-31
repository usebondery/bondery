"use client";

import { extractUsername } from "@bondery/helpers";
import { ModalTitle } from "@bondery/mantine-next";
import { modals } from "@mantine/modals";
import { IconUserPlus } from "@tabler/icons-react";
import { usePeoplePageTranslations } from "@/lib/i18n/generated/hooks";
import { createModalId } from "@/lib/modals";
import { AddContactForm, type AddContactFormProps } from "./add-contact/AddContactForm";
import { endAddContactDraft, startAddContactDraft } from "./add-contact/addContactDraft";
import { createDetail } from "./add-contact/contactDetails";

interface OpenAddContactModalOptions extends Omit<AddContactFormProps, "modalId"> {
  initialFullName?: string;
  initialLinkedin?: string;
  onClose?: () => void;
}

function AddContactModalTitle() {
  const t = usePeoplePageTranslations();
  return <ModalTitle icon={<IconUserPlus size={24} />} text={t("AddContactModal.Title")} />;
}

export function openAddContactModal({
  initialFullName = "",
  initialLinkedin = "",
  onClose,
  ...formProps
}: OpenAddContactModalOptions = {}) {
  const modalId = createModalId("add-contact");
  startAddContactDraft(modalId, {
    // LinkedIn is the first network, so a new link starts with it.
    details: initialLinkedin
      ? [createDetail("link", [], extractUsername("linkedin", initialLinkedin))]
      : [],
    fullName: initialFullName,
  });

  modals.open({
    children: <AddContactForm modalId={modalId} {...formProps} />,
    modalId,
    onClose: () => {
      endAddContactDraft(modalId);
      onClose?.();
    },
    size: "md",
    title: <AddContactModalTitle />,
    trapFocus: true,
  });
}
