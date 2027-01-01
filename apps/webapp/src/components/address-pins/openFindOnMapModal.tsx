"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { geocodeSuggestionDisplayLabel } from "@bondery/helpers/geocode";
import {
  errorNotificationTemplate,
  ModalFooter,
  ModalTitle,
  PersonChip,
} from "@bondery/mantine-next";
import type {
  AddressWithoutPin,
  ContactAddressFields,
  SetAddressPinRequest,
} from "@bondery/schemas";
import { Group, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { IconMapPin } from "@tabler/icons-react";
import { type FormEvent, useState } from "react";
import { LocationLookupInput } from "@/components/shell/LocationLookupInput";
import { useAddressPinsTranslations, useCommonTranslations } from "@/lib/i18n/generated/hooks";
import { createModalId, useModalDismiss } from "@/lib/modals";
import { useSetAddressPinMutation } from "@/lib/query/hooks/useAddressPins";

/** The place of a suggestion, or `null` when it has no point on the map. */
function placeOf(address: ContactAddressFields): SetAddressPinRequest | null {
  const { latitude, longitude } = address;
  if (latitude === null || longitude === null) {
    return null;
  }
  return {
    addressCity: address.addressCity,
    addressCountry: address.addressCountry,
    addressCountryCode: address.addressCountryCode,
    addressGranularity: address.addressGranularity,
    addressState: address.addressState,
    latitude,
    longitude,
    timezone: address.timezone,
  };
}

function FindOnMapTitle() {
  const t = useAddressPinsTranslations();
  return <ModalTitle icon={<IconMapPin size={24} />} text={t("FindTitle")} />;
}

function FindOnMapForm({ address, modalId }: { address: AddressWithoutPin; modalId: string }) {
  const t = useAddressPinsTranslations();
  const tCommon = useCommonTranslations();
  const pinMutation = useSetAddressPinMutation();
  const [value, setValue] = useState("");
  /** The chosen place and its text. It counts only while the field still shows that text. */
  const [choice, setChoice] = useState<{ place: SetAddressPinRequest | null; text: string } | null>(
    null,
  );
  const { closeModal, closeModalSync } = useModalDismiss(modalId, pinMutation.isPending);
  const place = choice?.text === value ? choice.place : null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!place) {
      return;
    }
    try {
      await pinMutation.mutateAsync({ addressId: address.id, place });
      closeModalSync();
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("CouldNotAddPin"),
        }),
      );
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <Stack gap="md">
        <Group gap="xs">
          <PersonChip person={address.contact} />
          <Text size="sm" style={{ overflowWrap: "anywhere" }}>
            {address.value}
          </Text>
        </Group>
        <LocationLookupInput
          disabled={pinMutation.isPending}
          hasAutofocus
          label={t("FindLabel")}
          onChange={setValue}
          onSuggestionSelect={(suggestion) =>
            setChoice({
              place: placeOf(suggestion),
              text: geocodeSuggestionDisplayLabel(suggestion),
            })
          }
          placeholder={t("FindPlaceholder")}
          value={value}
        />
        <ModalFooter
          actionDisabled={!place}
          actionLabel={t("AddPin")}
          actionLoading={pinMutation.isPending}
          actionType="submit"
          cancelDisabled={pinMutation.isPending}
          cancelLabel={tCommon("actions.cancel")}
          onCancel={closeModal}
        />
      </Stack>
    </form>
  );
}

/** Picks the place of a saved address. The saved text does not change. */
export function openFindOnMapModal(address: AddressWithoutPin) {
  const modalId = createModalId("find-on-map");

  modals.open({
    children: <FindOnMapForm address={address} modalId={modalId} />,
    modalId,
    title: <FindOnMapTitle />,
  });
}
