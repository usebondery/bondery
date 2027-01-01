"use client";

import { buildManualContactAddress } from "@bondery/helpers/address";
import { geocodeSuggestionDisplayLabel } from "@bondery/helpers/geocode";
import { generateId } from "@bondery/helpers/ids";
import { ModalFooter, ModalTitle } from "@bondery/mantine-next";
import type {
  ContactAddressEntry,
  ContactAddressFields,
  ContactAddressType,
} from "@bondery/schemas";
import { Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconMapPin } from "@tabler/icons-react";
import { type FormEvent, useState } from "react";
import { LocationLookupInput } from "@/components/shell/LocationLookupInput";
import { useCommonTranslations, useContactAddressTranslations } from "@/lib/i18n/generated/hooks";
import { createModalId, useModalDismiss } from "@/lib/modals";
import { hasValidCoordinates } from "../../utils/contactAddressUtils";
import { ContactTypePicker } from "./ContactTypePicker";
import { useAddressTypeOptions } from "./useAddressTypeOptions";

interface AddressModalOptions {
  defaultType: ContactAddressType;
  /** The address to edit. Leave it out to add one. */
  entry?: ContactAddressEntry;
  /** Saves the address and reports failures. The form stays open when it gives `false`. */
  onSave: (address: ContactAddressEntry) => Promise<boolean>;
}

function AddressModalTitle({ isEditing }: { isEditing: boolean }) {
  const t = useContactAddressTranslations();
  return (
    <ModalTitle
      icon={<IconMapPin size={24} />}
      text={isEditing ? t("EditAddressTitle") : t("AddAddressTitle")}
    />
  );
}

function AddressForm({
  defaultType,
  entry,
  modalId,
  onSave,
}: AddressModalOptions & { modalId: string }) {
  const t = useContactAddressTranslations();
  const tCommon = useCommonTranslations();
  const typeOptions = useAddressTypeOptions();
  const [type, setType] = useState<ContactAddressType>(entry?.type ?? defaultType);
  const [value, setValue] = useState(entry?.value ?? "");
  /** The last known place and its text. It counts only while the field still shows that text. */
  const [place, setPlace] = useState<{ address: ContactAddressFields; text: string } | null>(
    entry ? { address: entry, text: entry.value } : null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { closeModal } = useModalDismiss(modalId, isSubmitting);
  const trimmedValue = value.trim();
  /** A street address with the pin of its city. The saved text must still be in the field. */
  const isApproximate =
    Boolean(entry?.addressLine1) &&
    entry?.addressGranularity !== "address" &&
    hasValidCoordinates(entry?.latitude ?? null, entry?.longitude ?? null) &&
    trimmedValue === entry?.value.trim();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!trimmedValue) {
      return;
    }
    const base =
      place?.text.trim() === trimmedValue
        ? place.address
        : buildManualContactAddress({ type, value: trimmedValue });
    setIsSubmitting(true);
    const isSaved = await onSave({
      ...base,
      id: entry?.id ?? generateId(),
      label: entry?.label ?? base.label,
      type,
      value: trimmedValue,
    });
    setIsSubmitting(false);
    if (isSaved) {
      closeModal();
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <Stack gap="md">
        <LocationLookupInput
          disabled={isSubmitting}
          hasAutofocus
          label={t("Line1Label")}
          onChange={setValue}
          onSuggestionSelect={(address) =>
            setPlace({ address, text: geocodeSuggestionDisplayLabel(address) })
          }
          placeholder={t("LookupPlaceholder")}
          value={value}
        />
        {isApproximate ? (
          <Text c="dimmed" size="sm">
            {t("ApproximatePin")}
          </Text>
        ) : null}
        <ContactTypePicker
          ariaLabel={t("TypeLabel")}
          disabled={isSubmitting}
          label={t("TypeLabel")}
          onChange={(nextType) => setType(nextType as ContactAddressType)}
          options={typeOptions}
          value={type}
        />
        <ModalFooter
          actionDisabled={!trimmedValue || isSubmitting}
          actionLabel={tCommon("actions.save")}
          actionLoading={isSubmitting}
          actionType="submit"
          cancelDisabled={isSubmitting}
          cancelLabel={tCommon("actions.cancel")}
          onCancel={closeModal}
        />
      </Stack>
    </form>
  );
}

/** Adds an address, or edits `entry`. A dialog on desktop, a sheet on a phone. */
export function openAddressModal(options: AddressModalOptions) {
  const modalId = createModalId("address");

  modals.open({
    children: <AddressForm {...options} modalId={modalId} />,
    modalId,
    title: <AddressModalTitle isEditing={Boolean(options.entry)} />,
  });
}
