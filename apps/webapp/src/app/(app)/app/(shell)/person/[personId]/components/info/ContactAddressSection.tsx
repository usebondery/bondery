"use client";

import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate } from "@bondery/mantine-next";
import {
  CONTACT_LIMITS,
  type Contact,
  type ContactAddressEntry,
  type ContactAddressType,
  firstZodErrorMessage,
  replaceAddressesSchema,
} from "@bondery/schemas";
import { Paper } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useState } from "react";
import { PeopleMap, type PeopleMapFocus, type PeopleMapMarker } from "@/components/map/PeopleMap";
import { useContactAddressTranslations } from "@/lib/i18n/generated/hooks";
import {
  type ContactAddressSavePayload,
  type EditableAddress,
  hasValidCoordinates,
  toEditableAddresses,
} from "../../utils/contactAddressUtils";
import { AddressRow } from "./AddressRow";
import { openAddressModal } from "./openAddressModal";
import classes from "./PersonFacts.module.css";
import { PersonFactsSection } from "./PersonFactsSection";
import { useAddressTypeOptions } from "./useAddressTypeOptions";

const TYPE_ORDER: ContactAddressType[] = ["home", "work", "other"];
const STREET_ZOOM = 14;

interface ContactAddressSectionProps {
  contact: Contact;
  isSaving?: boolean;
  /** Gives `false` after a failure, which it reports itself. */
  onSave: (payload: ContactAddressSavePayload) => Promise<boolean>;
}

function toMarkers(
  addresses: EditableAddress[],
  typeOptions: ReturnType<typeof useAddressTypeOptions>,
): PeopleMapMarker[] {
  return addresses
    .filter((entry) => hasValidCoordinates(entry.latitude, entry.longitude))
    .map((entry) => {
      const type = typeOptions.find((option) => option.value === entry.type);
      const label = type?.label ?? entry.value;
      return {
        id: entry.id,
        latitude: Number(entry.latitude),
        longitude: Number(entry.longitude),
        name: `${label}: ${entry.value}`,
        place: { address: entry.value, emoji: type?.icon ?? "📍", label },
      };
    });
}

/** The place that the app offers as the location of the person after a save. */
function toLocation(
  entry: ContactAddressEntry | null | undefined,
): ContactAddressSavePayload["suggestedLocation"] {
  if (!(entry && hasValidCoordinates(entry.latitude, entry.longitude))) {
    return null;
  }
  return { latitude: entry.latitude, location: entry.value, longitude: entry.longitude };
}

export function ContactAddressSection({
  contact,
  isSaving = false,
  onSave,
}: ContactAddressSectionProps) {
  const t = useContactAddressTranslations();
  const [mapFocus, setMapFocus] = useState<PeopleMapFocus | null>(null);
  const addresses = toEditableAddresses(contact);
  const markers = toMarkers(addresses, useAddressTypeOptions());
  const [firstMarker] = markers;

  const saveAddresses = async (
    nextAddresses: ContactAddressEntry[],
    locationSource?: ContactAddressEntry | null,
  ): Promise<boolean> => {
    const parsed = replaceAddressesSchema.safeParse(nextAddresses);
    if (!parsed.success) {
      notifications.show(
        errorNotificationTemplate({
          description: firstZodErrorMessage(parsed.error),
          title: t("SaveErrorTitle"),
        }),
      );
      return false;
    }
    return await onSave({
      addresses: parsed.data,
      suggestedLocation: toLocation(locationSource),
    });
  };

  const openForm = (entry?: EditableAddress) => {
    openAddressModal({
      defaultType:
        TYPE_ORDER.find((type) => addresses.every((address) => address.type !== type)) ?? "other",
      entry,
      onSave: (address) => {
        if (!entry) {
          return saveAddresses([...addresses, address], address);
        }
        const nextAddresses = addresses.map((item) => (item.id === entry.id ? address : item));
        // A new type alone moves nobody, so it does not ask about the location.
        return saveAddresses(nextAddresses, address.value === entry.value ? null : address);
      },
    });
  };

  const getHandlers = (entry: EditableAddress) => {
    const others = addresses.filter((item) => item.id !== entry.id);
    return {
      onDelete: () => detachPromise(saveAddresses(others, others[0])),
      onEdit: () => openForm(entry),
      onSetLocation: () =>
        detachPromise(
          onSave({
            addresses,
            forceLocation: true,
            locationOnly: true,
            suggestedLocation: toLocation(entry),
          }),
        ),
      onSetPreferred: () => detachPromise(saveAddresses([entry, ...others], entry)),
      onSetTimezone: (timezone: string) =>
        detachPromise(
          onSave({ addresses: [], suggestedLocation: null, timezone, timezoneOnly: true }),
        ),
      onShowOnMap: () =>
        setMapFocus({
          latitude: Number(entry.latitude),
          longitude: Number(entry.longitude),
          token: `${entry.id}-${Date.now()}`,
          zoom: STREET_ZOOM,
        }),
    };
  };

  return (
    <PersonFactsSection
      addLabel={t("AddAddressAction")}
      addLimitReason={
        addresses.length >= CONTACT_LIMITS.maxAddresses ? t("MaxAddressesReached") : undefined
      }
      emptyText={t("NoAddresses")}
      isBusy={isSaving}
      onAdd={() => openForm()}
      title={t("Title")}
    >
      {addresses.length > 0 ? (
        <Paper className={classes["card"]} radius="md" withBorder>
          <div className={classes["addresses"]} data-has-map={firstMarker ? true : undefined}>
            <div>
              {addresses.map((entry, index) => (
                <AddressRow
                  entry={entry}
                  handlers={getHandlers(entry)}
                  isBusy={isSaving}
                  isPreferred={index === 0}
                  key={entry.id}
                  showsPreferred={addresses.length > 1}
                />
              ))}
            </div>
            {/* The map is not gated: its tiles come from OpenFreeMap, so drawing needs no
                credential of ours. Only address lookup is key-bound. */}
            {firstMarker ? (
              <div className={classes["map"]}>
                <div className={classes["mapCanvas"]}>
                  <PeopleMap
                    center={[firstMarker.latitude, firstMarker.longitude]}
                    disableChipNavigation
                    fitOnLoad
                    focus={mapFocus}
                    height="100%"
                    hideFrame
                    markers={markers}
                    zoom={STREET_ZOOM}
                  />
                </div>
              </div>
            ) : null}
          </div>
        </Paper>
      ) : null}
    </PersonFactsSection>
  );
}
