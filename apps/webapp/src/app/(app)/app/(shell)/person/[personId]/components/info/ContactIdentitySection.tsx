// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync and controlled local state for React Compiler
"use client";

import { detachPromise } from "@bondery/helpers/async";
import { geocodeSuggestionDisplayLabel } from "@bondery/helpers/geocode";
import { errorNotificationTemplate, successNotificationTemplate } from "@bondery/mantine-next";
import {
  CONTACT_FIELD_MAX_LENGTHS,
  type Contact,
  type EmailEntry,
  firstZodErrorMessage,
  type PhoneEntry,
  type UpdateContactInput,
} from "@bondery/schemas";
import { Flex, SimpleGrid, Stack } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconBriefcase } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { LocationLookupInput } from "@/components/shell/LocationLookupInput";
import {
  type ProfileField,
  type ProfileFieldConfig,
  useContactIdentityFieldConfigs,
} from "@/lib/i18n/useContactIdentityFieldConfigs";
import { useUpdateContactMutation } from "@/lib/query/hooks/useContactMutations";
import { nonEmpty } from "@/lib/shared/nonEmpty";
import { ContactPhotoUploadButton } from "../chrome/ContactPhotoUploadButton";
import { SocialsSection } from "../socials/SocialsSection";
import { ContactNameFields } from "./ContactNameFields";
import { InlineEditableInput } from "./InlineEditableInput";

interface ContactIdentitySectionProps {
  contact: Contact;
  emails: EmailEntry[];
  onEmailsChange: (emails: EmailEntry[]) => void;
  onPhonesChange: (phones: PhoneEntry[]) => void;
  onSaveContactInfo: (payload?: { phones?: PhoneEntry[]; emails?: EmailEntry[] }) => void;
  personId: string;
  phones: PhoneEntry[];
  savingField: string | null;
}

/**
 * Manages inline editable profile fields (headline/location) with isolated state.
 * Keeps focus and typing local to avoid global page rerenders.
 */
function usePersonProfileFields(
  personId: string,
  options: {
    copy: ReturnType<typeof useContactIdentityFieldConfigs>["copy"];
    fieldConfigs: ProfileFieldConfig[];
    initialHeadline: string;
    initialLocation: string;
    profileFieldValidationSchemas: ReturnType<
      typeof useContactIdentityFieldConfigs
    >["profileFieldValidationSchemas"];
  },
) {
  const { copy, fieldConfigs, initialHeadline, initialLocation, profileFieldValidationSchemas } =
    options;
  const updateContactMutation = useUpdateContactMutation(personId);
  const [focusedField, setFocusedField] = useState<ProfileField | null>(null);
  const [savingByField, setSavingByField] = useState<Record<ProfileField, boolean>>({
    headline: false,
    location: false,
  });
  const [values, setValues] = useState<Record<ProfileField, string>>({
    headline: initialHeadline,
    location: initialLocation,
  });

  const persistedValuesRef = useRef<Record<ProfileField, string>>({
    headline: initialHeadline,
    location: initialLocation,
  });
  const placeCoordinatesRef = useRef<{ latitude: number; longitude: number } | null>(null);

  const persistProfileField = (field: ProfileField, value: string) => {
    persistedValuesRef.current[field] = value;
  };

  useEffect(() => {
    setValues({
      headline: initialHeadline,
      location: initialLocation,
    });
    persistedValuesRef.current = {
      headline: initialHeadline,
      location: initialLocation,
    };
    placeCoordinatesRef.current = null;
  }, [initialHeadline, initialLocation]);

  const updateField = (field: ProfileField, value: string) => {
    setValues((previous) => ({
      ...previous,
      [field]: value,
    }));

    if (field === "location") {
      placeCoordinatesRef.current = null;
    }
  };

  const savePlaceFromSuggestion = async (
    value: string,
    latitude: number | null,
    longitude: number | null,
  ) => {
    setValues((previous) => ({
      ...previous,
      location: value,
    }));

    if (latitude === null || longitude === null) {
      placeCoordinatesRef.current = null;
      return;
    }

    placeCoordinatesRef.current = { latitude, longitude };

    setSavingByField((previous) => ({
      ...previous,
      location: true,
    }));

    try {
      await updateContactMutation.mutateAsync({
        latitude,
        location: value,
        longitude,
      });

      persistedValuesRef.current.location = value;

      notifications.show(
        successNotificationTemplate({
          description: copy.locationUpdated,
          title: copy.savedTitle,
        }),
      );
    } catch {
      notifications.show(
        errorNotificationTemplate({
          description: copy.updateFieldFailed("location"),
          title: copy.errorTitle,
        }),
      );
    } finally {
      setSavingByField((previous) => ({
        ...previous,
        location: false,
      }));
    }
  };

  const saveField = async (field: ProfileField) => {
    const config = fieldConfigs.find((item) => item.field === field);
    if (!config) {
      return;
    }

    const value = values[field];
    const persistedValue = persistedValuesRef.current[field];

    if (value === persistedValue) {
      return;
    }

    const validation = profileFieldValidationSchemas[field].safeParse(value);
    if (!validation.success) {
      notifications.show(
        errorNotificationTemplate({
          description: firstZodErrorMessage(validation.error),
          title: copy.validationErrorTitle,
        }),
      );
      return;
    }

    setSavingByField((previous) => ({
      ...previous,
      [field]: true,
    }));

    try {
      const locationCoordinates = field === "location" ? placeCoordinatesRef.current : null;
      const payload: UpdateContactInput = {
        [field]: value,
      };

      if (field === "location" && locationCoordinates) {
        payload.latitude = locationCoordinates.latitude;
        payload.longitude = locationCoordinates.longitude;
      }

      await updateContactMutation.mutateAsync(payload);

      persistProfileField(field, value);

      notifications.show(
        successNotificationTemplate({
          description: copy.fieldUpdated(config.successLabel),
          title: copy.savedTitle,
        }),
      );
    } catch {
      notifications.show(
        errorNotificationTemplate({
          description: copy.updateFieldFailed(field),
          title: copy.errorTitle,
        }),
      );
    } finally {
      setSavingByField((previous) => ({
        ...previous,
        [field]: false,
      }));
    }
  };

  const handleBlur = (field: ProfileField) => {
    setFocusedField(null);
    detachPromise(saveField(field));
  };

  return {
    focusedField,
    handleBlur,
    savePlaceFromSuggestion,
    savingByField,
    setFocusedField,
    updateField,
    values,
  };
}

export function ContactIdentitySection({
  contact,
  personId,
  phones,
  emails,
  savingField,
  onPhonesChange,
  onEmailsChange,
  onSaveContactInfo,
}: ContactIdentitySectionProps) {
  const { profileFieldConfigs, profileFieldValidationSchemas, copy } =
    useContactIdentityFieldConfigs();
  const headlineConfig = profileFieldConfigs.find((config) => config.field === "headline");
  const locationConfig = profileFieldConfigs.find((config) => config.field === "location");
  const {
    values: profileValues,
    focusedField: focusedProfileField,
    savingByField: savingProfileByField,
    setFocusedField: setFocusedProfileField,
    updateField: updateProfileField,
    savePlaceFromSuggestion,
    handleBlur: handleProfileBlur,
  } = usePersonProfileFields(personId, {
    copy,
    fieldConfigs: profileFieldConfigs,
    initialHeadline: contact.headline ?? "",
    initialLocation: contact.location ?? "",
    profileFieldValidationSchemas,
  });

  return (
    <Flex align="center" direction={{ base: "column", sm: "row" }} gap="md">
      <ContactPhotoUploadButton
        avatarUrl={nonEmpty(contact.avatar) ?? null}
        contactId={personId}
        contactName={
          `${contact.firstName} ${contact.lastName ?? ""}`.trim() || copy.contactNameFallback
        }
        firstName={contact.firstName}
        isMyselfContact={contact.myself === true}
        lastName={contact.lastName}
      />

      <Stack flex={1} gap="xs" miw={0} w="100%">
        <ContactNameFields
          initialFirstName={contact.firstName || ""}
          initialLastName={contact.lastName ?? ""}
          initialMiddleName={contact.middleName ?? ""}
          isMyselfContact={contact.myself === true}
          personId={personId}
        />

        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" verticalSpacing="xs">
          <InlineEditableInput
            aria-label={headlineConfig?.placeholder ?? ""}
            isFocused={focusedProfileField === "headline"}
            isSaving={savingProfileByField.headline}
            leftSection={<IconBriefcase size={18} />}
            maxLength={CONTACT_FIELD_MAX_LENGTHS.headline}
            onBlur={() => handleProfileBlur("headline")}
            onChange={(value) => updateProfileField("headline", value)}
            onFocus={() => setFocusedProfileField("headline")}
            placeholder={headlineConfig?.placeholder ?? ""}
            showCounter
            value={profileValues.headline}
          />

          <div>
            <LocationLookupInput
              ariaLabel={locationConfig?.placeholder ?? ""}
              disabled={savingProfileByField.location}
              mode="place"
              onBlur={() => handleProfileBlur("location")}
              onChange={(value) => updateProfileField("location", value)}
              onSuggestionSelect={(selected) => {
                detachPromise(
                  savePlaceFromSuggestion(
                    geocodeSuggestionDisplayLabel(selected),
                    selected.latitude,
                    selected.longitude,
                  ),
                );
              }}
              placeholder={locationConfig?.placeholder ?? ""}
              value={profileValues.location}
            />
          </div>
        </SimpleGrid>

        <SocialsSection
          contact={contact}
          emails={emails}
          onEmailsChange={onEmailsChange}
          onPhonesChange={onPhonesChange}
          onSaveContactInfo={onSaveContactInfo}
          personId={personId}
          phones={phones}
          savingField={savingField}
        />
      </Stack>
    </Flex>
  );
}
