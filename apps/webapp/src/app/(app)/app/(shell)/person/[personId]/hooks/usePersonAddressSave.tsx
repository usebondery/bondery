"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { resolveToCanonicalTimezone } from "@bondery/helpers/locale";
import { errorNotificationTemplate, ModalTitle } from "@bondery/mantine-next";
import type { Contact, UpdateContactInput } from "@bondery/schemas";
import type { TranslateFn } from "@bondery/translations";
import { Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconClock, IconMapPin } from "@tabler/icons-react";
import type { Dispatch, SetStateAction } from "react";
import { openStandardConfirmModal } from "@/components/modals/openStandardConfirmModal";
import { useFeature } from "@/hooks/useFeature";
import { fetchTimezoneForCoordinates } from "@/lib/api/geocode";
import type { useUpdateContactMutation } from "@/lib/query/hooks/useContactMutations";
import type { ContactAddressSavePayload } from "../utils/contactAddressUtils";

type UpdateContactMutation = ReturnType<typeof useUpdateContactMutation>;

interface UsePersonAddressSaveOptions {
  contact: Contact | null;
  handleContactFieldSave: (field: string, value: string) => Promise<void>;
  personId: string;
  setContact: Dispatch<SetStateAction<Contact | null>>;
  setSavingField: Dispatch<SetStateAction<string | null>>;
  tAddress: TranslateFn<"ContactAddress">;
  tCommon: TranslateFn<"common">;
  updateContactMutation: UpdateContactMutation;
}

export function usePersonAddressSave({
  contact,
  personId,
  setContact,
  setSavingField,
  tAddress,
  tCommon,
  updateContactMutation,
  handleContactFieldSave,
}: UsePersonAddressSaveOptions) {
  // Resolving a timezone from coordinates calls Mapy.com. Without it the prompt below would
  // only lead to an error toast, so it is not offered.
  const { isAvailable: canResolveTimezone } = useFeature("address-lookup");

  /** Gives `false` after a failure. The question about the location comes after a good save. */
  const handleSaveAddress = async (payload: ContactAddressSavePayload): Promise<boolean> => {
    if (!contact || !personId) {
      return false;
    }

    if (payload.timezoneOnly && payload.timezone) {
      await handleContactFieldSave("timezone", payload.timezone);
      return true;
    }

    setSavingField("address");

    if (payload.locationOnly && payload.suggestedLocation) {
      try {
        await updateContactMutation.mutateAsync({
          latitude: payload.suggestedLocation.latitude,
          location: payload.suggestedLocation.location,
          longitude: payload.suggestedLocation.longitude,
        });
        setContact((previous) => {
          if (!previous) {
            return previous;
          }
          return {
            ...previous,
            latitude: payload.suggestedLocation?.latitude ?? null,
            location: payload.suggestedLocation?.location ?? null,
            longitude: payload.suggestedLocation?.longitude ?? null,
          };
        });
        const lat = payload.suggestedLocation.latitude;
        const lon = payload.suggestedLocation.longitude;
        if (canResolveTimezone && lat !== null && lon !== null) {
          openStandardConfirmModal({
            cancelLabel: tAddress("LocationUpdateCancel"),
            confirmLabel: tAddress("LocationUpdateConfirm"),
            message: <Text size="sm">{tAddress("TimezoneUpdateModalMessage")}</Text>,
            onConfirm: async () => {
              setSavingField("address");
              try {
                const rawTz = await fetchTimezoneForCoordinates(lat, lon).catch(() => null);
                const canonical = rawTz ? resolveToCanonicalTimezone(rawTz) : null;
                if (!canonical) {
                  notifications.show(
                    errorNotificationTemplate({
                      description: "",
                      title: tAddress("SetAsTimezoneError"),
                    }),
                  );
                  return;
                }
                await updateContactMutation.mutateAsync({ timezone: canonical });
                setContact((previous) =>
                  previous ? { ...previous, timezone: canonical } : previous,
                );
              } catch {
                notifications.show(
                  errorNotificationTemplate({
                    description: tCommon("feedback.tryAgain"),
                    title: tAddress("SetAsTimezoneError"),
                  }),
                );
              } finally {
                setSavingField(null);
              }
            },
            title: (
              <ModalTitle
                icon={<IconClock size={18} />}
                text={tAddress("TimezoneUpdateModalTitle")}
              />
            ),
          });
        }
        return true;
      } catch {
        notifications.show(
          errorNotificationTemplate({
            description: tAddress("LocationUpdateErrorMessage"),
            title: tAddress("LocationUpdateErrorTitle"),
          }),
        );
        return false;
      } finally {
        setSavingField(null);
      }
    }

    try {
      await updateContactMutation.mutateAsync({ addresses: payload.addresses });

      setContact((previous) => {
        if (!previous) {
          return previous;
        }
        return {
          ...previous,
          addresses: payload.addresses,
        };
      });

      if (payload.suggestedLocation) {
        const applyLocationUpdate = async () => {
          setSavingField("address");
          try {
            const lat = payload.suggestedLocation?.latitude;
            const lon = payload.suggestedLocation?.longitude;

            let canonicalTimezone: string | null = null;
            if (lat !== null && lat !== undefined && lon !== null && lon !== undefined) {
              const rawTz = await fetchTimezoneForCoordinates(lat, lon).catch(() => null);
              if (rawTz) {
                canonicalTimezone = resolveToCanonicalTimezone(rawTz);
              }
            }

            const locationPatch: UpdateContactInput = {
              latitude: lat,
              location: payload.suggestedLocation?.location,
              longitude: lon,
            };
            if (canonicalTimezone) {
              locationPatch.timezone = canonicalTimezone;
            }

            await updateContactMutation.mutateAsync(locationPatch);
            setContact((previous) => {
              if (!previous) {
                return previous;
              }
              return {
                ...previous,
                latitude: payload.suggestedLocation?.latitude ?? null,
                location: payload.suggestedLocation?.location ?? null,
                longitude: payload.suggestedLocation?.longitude ?? null,
                ...(canonicalTimezone ? { timezone: canonicalTimezone } : {}),
              };
            });
          } catch {
            notifications.show(
              errorNotificationTemplate({
                description: tAddress("LocationUpdateErrorMessage"),
                title: tAddress("LocationUpdateErrorTitle"),
              }),
            );
          } finally {
            setSavingField(null);
          }
        };

        if (payload.forceLocation) {
          detachPromise(applyLocationUpdate());
        } else {
          openStandardConfirmModal({
            cancelLabel: tAddress("LocationUpdateCancel"),
            confirmLabel: tAddress("LocationUpdateConfirm"),
            message: <Text size="sm">{tAddress("LocationUpdateModalMessage")}</Text>,
            onConfirm: applyLocationUpdate,
            title: (
              <ModalTitle
                icon={<IconMapPin size={18} />}
                text={tAddress("LocationUpdateModalTitle")}
              />
            ),
          });
        }
      }
      return true;
    } catch (error) {
      const message = getUserFacingError(error, tCommon);
      notifications.show(
        errorNotificationTemplate({
          description: message,
          title: tAddress("SaveErrorTitle"),
        }),
      );
      return false;
    } finally {
      setSavingField(null);
    }
  };

  return { handleSaveAddress };
}
