"use client";

import { detachPromise } from "@bondery/helpers/async";
import { geocodeSuggestionDisplayLabel } from "@bondery/helpers/geocode";
import { resolveToCanonicalTimezone } from "@bondery/helpers/locale";
import { ActionIconButton, ActionIconLink, errorNotificationTemplate } from "@bondery/mantine-next";
import type { ContactAddressEntry, ContactAddressType } from "@bondery/schemas";
import type { TranslateFn } from "@bondery/translations";
import { Card, Group, Menu, Stack, Tooltip } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconAdjustments,
  IconBrandGoogle,
  IconBrandWaze,
  IconChevronRight,
  IconClock,
  IconCompass,
  IconCopy,
  IconDotsVertical,
  IconLoader2,
  IconMapPin,
  IconMapPinSearch,
  IconMapPinStar,
  IconRoute,
  IconStar,
  IconTrash,
} from "@tabler/icons-react";
import Image from "next/image";
import type { PeopleMapFocus } from "@/components/map/PeopleMap";
import { LocationLookupInput } from "@/components/shell/LocationLookupInput";
import { useFeature } from "@/hooks/useFeature";
import { fetchTimezoneForCoordinates } from "@/lib/api/geocode";
import { copyWithNotification } from "@/lib/clipboard/copyWithNotification";
import { useCommonTranslations } from "@/lib/i18n/generated/hooks";
import {
  applyGeocodedSuggestion,
  type ContactAddressSavePayload,
  type EditableAddress,
  hasValidCoordinates,
  toSuggestionKey,
} from "../../utils/contactAddressUtils";
import { ContactTypePicker, type ContactTypePickerOption } from "./ContactTypePicker";

interface ContactAddressEntryCardProps {
  addresses: EditableAddress[];
  detectingTimezoneId: string | null;
  entry: EditableAddress;
  isPreferred: boolean;
  isSaving?: boolean;
  onSave: (payload: ContactAddressSavePayload) => void;
  onSaveNow: (
    addrList: EditableAddress[],
    locationAnchor?: EditableAddress | null,
    forceLocation?: boolean,
  ) => void;
  onSetAddresses: (addresses: EditableAddress[]) => void;
  onSetDetectingTimezoneId: (id: string | null) => void;
  onSetMapFocus: (focus: PeopleMapFocus) => void;
  onSetSuggestionsByValue: React.Dispatch<
    React.SetStateAction<Record<string, ContactAddressEntry>>
  >;
  t: TranslateFn<"ContactAddress">;
  typeOptions: ContactTypePickerOption[];
}

export function ContactAddressEntryCard({
  entry,
  isPreferred,
  isSaving,
  addresses,
  typeOptions,
  detectingTimezoneId,
  onSetAddresses,
  onSetSuggestionsByValue,
  onSetMapFocus,
  onSetDetectingTimezoneId,
  onSave,
  onSaveNow,
  t,
}: ContactAddressEntryCardProps) {
  const tCommon = useCommonTranslations();
  const addressLookup = useFeature("address-lookup");

  return (
    <Card
      key={entry.id}
      p="sm"
      radius="md"
      shadow="none"
      style={{
        borderColor: isPreferred ? "var(--mantine-color-orange-6)" : undefined,
      }}
      withBorder
    >
      <Stack gap="xs">
        <Group align="center" gap="xs" wrap="nowrap">
          <ActionIconLink
            ariaLabel={t("LookupLabel")}
            color={isPreferred ? "orange" : "blue"}
            disabled={!entry.value}
            href={
              entry.value
                ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(entry.value)}`
                : undefined
            }
            icon={isPreferred ? <IconMapPinStar /> : <IconMapPin />}
            variant="light"
          />

          <LocationLookupInput
            ariaLabel={t("LookupLabel")}
            disabled={isSaving}
            onChange={(value) =>
              onSetAddresses(
                addresses.map((address) => {
                  const resolveValue = (): EditableAddress => {
                    if (address.id === entry.id) {
                      if (value === address.value) {
                        return address;
                      }
                      return {
                        ...address,
                        addressFormatted: null,
                        addressGeocodeSource: "manual",
                        latitude: null,
                        longitude: null,
                        value,
                      };
                    }
                    return address;
                  };
                  return resolveValue();
                }),
              )
            }
            onSuggestionSelect={(selected) => {
              const enriched = applyGeocodedSuggestion(selected, entry.type);
              onSetSuggestionsByValue((previous) => ({
                ...previous,
                [toSuggestionKey(geocodeSuggestionDisplayLabel(selected))]: selected,
              }));
              const newAddresses = addresses.map((address) =>
                address.id === entry.id ? { ...address, ...enriched } : address,
              );
              onSetAddresses(newAddresses);
              const anchorEntry = newAddresses.find((a) => a.id === entry.id);
              onSaveNow(newAddresses, anchorEntry);
            }}
            placeholder={t("LookupPlaceholder")}
            style={{ flex: "1 1 auto" }}
            value={entry.value}
          />

          <ContactTypePicker
            ariaLabel={t("TypeLabel")}
            disabled={isSaving}
            onChange={(value) =>
              onSetAddresses(
                addresses.map((address) =>
                  address.id === entry.id
                    ? { ...address, type: value as ContactAddressType }
                    : address,
                ),
              )
            }
            options={typeOptions}
            style={{ flex: "0 0 130px" }}
            value={entry.type}
          />

          <Menu position="bottom-end" withinPortal>
            <Menu.Target>
              <ActionIconButton
                aria-label={t("ActionsLabel")}
                disabled={isSaving}
                icon={<IconDotsVertical />}
                variant="subtle"
              />
            </Menu.Target>
            <Menu.Dropdown>
              <Tooltip
                disabled={Boolean(entry.value)}
                label={t("DisabledReasonEmptyAddress")}
                withinPortal
              >
                <span>
                  <Menu.Item
                    disabled={!entry.value}
                    leftSection={<IconCopy size={14} />}
                    onClick={() => {
                      detachPromise(
                        copyWithNotification({
                          errorDescription: tCommon("feedback.copyFailedDescription"),
                          errorTitle: t("AddressCopyFailedTitle"),
                          successTitle: t("AddressCopiedMessage"),
                          text: entry.value || "",
                        }),
                      );
                    }}
                  >
                    {t("CopyAction")}
                  </Menu.Item>
                </span>
              </Tooltip>
              <Tooltip
                disabled={hasValidCoordinates(entry.latitude, entry.longitude)}
                label={t("DisabledReasonNoCoordinates")}
                withinPortal
              >
                <span>
                  <Menu.Item
                    disabled={!hasValidCoordinates(entry.latitude, entry.longitude)}
                    leftSection={<IconMapPinSearch size={14} />}
                    onClick={() => {
                      if (!hasValidCoordinates(entry.latitude, entry.longitude)) {
                        return;
                      }

                      onSetMapFocus({
                        latitude: entry.latitude as number,
                        longitude: entry.longitude as number,
                        token: `${entry.id}-${Date.now()}`,
                        zoom: 14,
                      });
                    }}
                  >
                    {t("ShowOnMapAction")}
                  </Menu.Item>
                </span>
              </Tooltip>
              <Menu.Sub>
                <Menu.Sub.Target>
                  <Menu.Sub.Item
                    leftSection={<IconAdjustments size={14} />}
                    rightSection={<IconChevronRight size={14} />}
                  >
                    {t("SetAsAction")}
                  </Menu.Sub.Item>
                </Menu.Sub.Target>

                <Menu.Sub.Dropdown>
                  <Menu.Item
                    disabled={!hasValidCoordinates(entry.latitude, entry.longitude)}
                    leftSection={<IconCompass size={14} />}
                    onClick={() => {
                      const anchorValue = entry.value.trim();
                      const normalized = addresses
                        .map((a) => ({ ...a, value: a.value.trim() }))
                        .filter((a) => a.value.length > 0)
                        .map(({ id, ...rest }) => rest);
                      const locationSource =
                        normalized.find((e) => e.value === anchorValue) ?? normalized[0];
                      if (!locationSource) {
                        return;
                      }
                      onSave({
                        addresses: normalized,
                        forceLocation: true,
                        locationOnly: true,
                        suggestedLocation: {
                          latitude: locationSource.latitude,
                          location: locationSource.value,
                          longitude: locationSource.longitude,
                        },
                      });
                    }}
                  >
                    {t("SetAsLocation")}
                  </Menu.Item>

                  <Menu.Item
                    disabled={isPreferred}
                    leftSection={<IconStar size={14} />}
                    onClick={() => {
                      const selected = addresses.find((address) => address.id === entry.id);
                      if (!selected) {
                        return;
                      }
                      const newAddresses = [
                        selected,
                        ...addresses.filter((address) => address.id !== entry.id),
                      ];
                      onSetAddresses(newAddresses);
                      onSaveNow(newAddresses);
                    }}
                  >
                    {t("SetAsPreferred")}
                  </Menu.Item>

                  {/* Deriving a timezone from an address needs the geocode proxy, which has
                      no key here, so the row the app cannot fill is not offered. The timezone
                      picker on the person's preferences stays: a user sets that one by hand.
                      See ADR 0038 section 9. */}
                  {addressLookup.isAvailable ? (
                    <Tooltip
                      disabled={hasValidCoordinates(entry.latitude, entry.longitude)}
                      label={t("DisabledReasonNoCoordinates")}
                      withinPortal
                    >
                      <span>
                        <Menu.Item
                          leftSection={
                            detectingTimezoneId === entry.id ? (
                              <span className="animate-spin">
                                <IconLoader2 size={14} />
                              </span>
                            ) : (
                              <IconClock size={14} />
                            )
                          }
                          onClick={async () => {
                            if (
                              !hasValidCoordinates(entry.latitude, entry.longitude) ||
                              detectingTimezoneId !== null
                            ) {
                              return;
                            }
                            onSetDetectingTimezoneId(entry.id);
                            try {
                              const tz = await fetchTimezoneForCoordinates(
                                entry.latitude as number,
                                entry.longitude as number,
                              );
                              if (!tz) {
                                notifications.show(
                                  errorNotificationTemplate({
                                    description: "",
                                    title: t("SetAsTimezoneError"),
                                  }),
                                );
                                return;
                              }
                              const canonical = resolveToCanonicalTimezone(tz);
                              onSave({
                                addresses: [],
                                suggestedLocation: null,
                                timezone: canonical,
                                timezoneOnly: true,
                              });
                            } catch {
                              notifications.show(
                                errorNotificationTemplate({
                                  description: "",
                                  title: t("SetAsTimezoneError"),
                                }),
                              );
                            } finally {
                              onSetDetectingTimezoneId(null);
                            }
                          }}
                        >
                          {detectingTimezoneId === entry.id
                            ? t("DetectingTimezone")
                            : t("SetAsTimezone")}
                        </Menu.Item>
                      </span>
                    </Tooltip>
                  ) : null}
                </Menu.Sub.Dropdown>
              </Menu.Sub>
              <Menu.Sub>
                <Menu.Sub.Target>
                  <Tooltip
                    disabled={Boolean(entry.value)}
                    label={t("DisabledReasonEmptyAddress")}
                    withinPortal
                  >
                    <span>
                      <Menu.Sub.Item
                        disabled={!entry.value}
                        leftSection={<IconRoute size={14} />}
                        rightSection={<IconChevronRight size={14} />}
                      >
                        {t("OpenInMapsAction")}
                      </Menu.Sub.Item>
                    </span>
                  </Tooltip>
                </Menu.Sub.Target>

                <Menu.Sub.Dropdown>
                  <Menu.Item
                    leftSection={<IconBrandGoogle size={14} />}
                    onClick={() => {
                      const query = encodeURIComponent(entry.value);
                      window.open(
                        `https://www.google.com/maps/search/?api=1&query=${query}`,
                        "_blank",
                        "noopener,noreferrer",
                      );
                    }}
                  >
                    {t("OpenInGoogleMaps")}
                  </Menu.Item>
                  <Menu.Item
                    leftSection={
                      <Image alt="Mapy.com" height={14} src="/icons/brands/mapy.svg" width={14} />
                    }
                    onClick={() => {
                      const query = encodeURIComponent(entry.value);
                      window.open(
                        `https://mapy.com/en/zakladni?q=${query}`,
                        "_blank",
                        "noopener,noreferrer",
                      );
                    }}
                  >
                    {t("OpenInMapy")}
                  </Menu.Item>
                  <Menu.Item
                    leftSection={<IconBrandWaze size={14} />}
                    onClick={() => {
                      const query = encodeURIComponent(entry.value);
                      window.open(
                        `https://waze.com/ul?q=${query}&navigate=yes`,
                        "_blank",
                        "noopener,noreferrer",
                      );
                    }}
                  >
                    {t("OpenInWaze")}
                  </Menu.Item>
                </Menu.Sub.Dropdown>
              </Menu.Sub>
              <Menu.Item
                color="red"
                leftSection={<IconTrash size={14} />}
                onClick={() => {
                  const newAddresses = addresses.filter((address) => address.id !== entry.id);
                  onSetAddresses(newAddresses);
                  onSaveNow(newAddresses);
                }}
              >
                {t("DeleteAction")}
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Group>
      </Stack>
    </Card>
  );
}
