"use client";

import { ModalFooter, ModalScrollLayout, ModalTitle } from "@bondery/mantine-next";
import { modals } from "@mantine/modals";
import { IconTags } from "@tabler/icons-react";
import { useCommonTranslations, useTagsInputTranslations } from "@/lib/i18n/generated/hooks";
import { createModalId } from "@/lib/modals";
import { TagPicker } from "./TagPicker";

function PersonTagsModalTitle() {
  const t = useTagsInputTranslations();
  return <ModalTitle icon={<IconTags size={20} stroke={1.5} />} text={t("EditTitle")} />;
}

function PersonTagsModalBody({ modalId, personId }: { modalId: string; personId: string }) {
  const tCommon = useCommonTranslations();
  return (
    <TagPicker personId={personId}>
      {({ rows, search }) => (
        <ModalScrollLayout
          fitContent
          footer={
            <ModalFooter
              actionLabel={tCommon("actions.done")}
              mt={0}
              onAction={() => modals.close(modalId)}
            />
          }
          header={search}
        >
          {rows}
        </ModalScrollLayout>
      )}
    </TagPicker>
  );
}

/** The tags of a person as a sheet. Desktop has room for a popover instead. */
export function openPersonTagsModal(personId: string) {
  const modalId = createModalId("person-tags");

  modals.open({
    children: <PersonTagsModalBody modalId={modalId} personId={personId} />,
    modalId,
    title: <PersonTagsModalTitle />,
  });
}
