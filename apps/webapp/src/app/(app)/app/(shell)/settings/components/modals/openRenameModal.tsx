"use client";

import { detachPromise } from "@bondery/helpers/async";
import { ModalFooter, ModalTitle } from "@bondery/mantine-next";
import { Stack, TextInput } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconPencil } from "@tabler/icons-react";
import { type FormEvent, useState } from "react";
import { useCommonTranslations } from "@/lib/i18n/generated/hooks";
import { createModalId, useModalDismiss } from "@/lib/modals";

interface OpenRenameModalOptions {
  fieldLabel: string;
  maxLength: number;
  name: string;
  /** Saves the trimmed name and reports a failure itself. Return false to keep the dialog open. */
  onRename: (name: string) => Promise<boolean>;
  title: string;
}

function RenameModalBody({
  fieldLabel,
  maxLength,
  modalId,
  name: initialName,
  onRename,
}: Omit<OpenRenameModalOptions, "title"> & { modalId: string }) {
  const tCommon = useCommonTranslations();
  const [name, setName] = useState(initialName);
  const [isSaving, setIsSaving] = useState(false);
  const { closeModal } = useModalDismiss(modalId, isSaving);
  const trimmed = name.trim();

  const save = async () => {
    if (trimmed === initialName) {
      closeModal();
      return;
    }
    setIsSaving(true);
    try {
      if (await onRename(trimmed)) {
        closeModal();
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (trimmed && !isSaving) {
      detachPromise(save());
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <Stack gap="md">
        <TextInput
          data-autofocus
          disabled={isSaving}
          label={fieldLabel}
          maxLength={maxLength}
          onChange={(event) => setName(event.currentTarget.value)}
          onFocus={(event) => event.currentTarget.select()}
          value={name}
        />
        <ModalFooter
          actionDisabled={!trimmed}
          actionLabel={tCommon("actions.save")}
          actionLoading={isSaving}
          actionType="submit"
          cancelDisabled={isSaving}
          cancelLabel={tCommon("actions.cancel")}
          onCancel={closeModal}
        />
      </Stack>
    </form>
  );
}

export function openRenameModal({ title, ...options }: OpenRenameModalOptions) {
  const modalId = createModalId("rename");

  modals.open({
    centered: true,
    children: <RenameModalBody modalId={modalId} {...options} />,
    modalId,
    title: <ModalTitle icon={<IconPencil size={20} stroke={1.5} />} text={title} />,
  });
}
