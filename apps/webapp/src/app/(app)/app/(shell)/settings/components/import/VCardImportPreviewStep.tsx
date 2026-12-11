"use client";

import { ModalFooter, ModalScrollLayout } from "@bondery/mantine-next";
import { Stack, Text } from "@mantine/core";
import { IconAddressBook, IconArrowLeft } from "@tabler/icons-react";
import type { ReactNode } from "react";
import {
  ImportPreviewBody,
  type ImportPreviewCount,
  type ImportPreviewPerson,
} from "./ImportPreviewBody";

interface VCardImportPreviewStepProps {
  backLabel: string;
  cancelLabel: string;
  /** The counts to show, already translated. */
  counts: ImportPreviewCount[];
  /** One line above the counts, such as what the import will do. */
  description: string;
  emptyLabel: string;
  importLabel: string;
  isImporting: boolean;
  /** Optional detection note above the preview description. */
  note?: ReactNode;
  onBack: () => void;
  onCancel: () => void;
  onImport: () => void;
  people: ImportPreviewPerson[];
  /** Heading above the chips. */
  peopleLabel: string;
  /** Shown after the chips when more contacts exist than the preview shows. */
  remainderLabel?: string;
}

/** Preview for a vCard file. Every valid contact is imported; nothing is selectable. */
export function VCardImportPreviewStep({
  backLabel,
  cancelLabel,
  counts,
  description,
  emptyLabel,
  remainderLabel,
  importLabel,
  isImporting,
  onBack,
  onCancel,
  note,
  onImport,
  people,
  peopleLabel,
}: VCardImportPreviewStepProps) {
  return (
    <ModalScrollLayout
      fitContent
      footer={
        <ModalFooter
          actionDisabled={isImporting}
          actionLabel={importLabel}
          actionLeftSection={!isImporting ? <IconAddressBook size={16} /> : undefined}
          actionLoading={isImporting}
          backDisabled={isImporting}
          backLabel={backLabel}
          backLeftSection={<IconArrowLeft size={16} />}
          cancelDisabled={isImporting}
          cancelLabel={cancelLabel}
          mt={0}
          onAction={onImport}
          onBack={onBack}
          onCancel={onCancel}
        />
      }
      header={
        <Stack gap="sm">
          {note}
          <Text c="dimmed" size="sm">
            {description}
          </Text>
        </Stack>
      }
    >
      <ImportPreviewBody
        counts={counts}
        emptyLabel={emptyLabel}
        people={people}
        peopleLabel={peopleLabel}
        remainderLabel={remainderLabel}
      />
    </ModalScrollLayout>
  );
}
