"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { createContactFromFullNameSchema } from "@bondery/helpers/forms";
import { errorNotificationTemplate } from "@bondery/mantine-next";
import type { Contact } from "@bondery/schemas";
import { notifications } from "@mantine/notifications";
import { useState } from "react";
import { captureEvent } from "@/lib/analytics/client";
import {
  useCommonTranslations,
  useContactPhotoUploadTranslations,
  usePeoplePageTranslations,
} from "@/lib/i18n/generated/hooks";
import {
  useCreateContactMutation,
  useUploadContactPhotoMutation,
} from "@/lib/query/hooks/useContactMutations";
import type { AddContactFormValues } from "./addContactDraft";
import { toContactFields } from "./contactDetails";

/**
 * Creates the person, then uploads the photo. A failed create shows in the form. A failed photo is a
 * notification, because the person exists by then.
 */
export function useSaveNewContact(defaultPrefix: string) {
  const t = usePeoplePageTranslations();
  const tCommon = useCommonTranslations();
  const tPhoto = useContactPhotoUploadTranslations();
  const createContactMutation = useCreateContactMutation();
  const uploadPhotoMutation = useUploadContactPhotoMutation();
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<{ reason: string; title: string } | null>(null);

  const savePhoto = async (contact: Contact, file: File): Promise<Contact> => {
    try {
      const { avatarUrl } = await uploadPhotoMutation.mutateAsync({ contactId: contact.id, file });
      return { ...contact, avatar: avatarUrl };
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: tPhoto("CouldNotSave"),
        }),
      );
      return contact;
    }
  };

  /** Returns `null` when the create failed. The form stays locked until `finishSaving` or a close. */
  const save = async (
    { details, fullName }: AddContactFormValues,
    photo: File | null,
  ): Promise<Contact | null> => {
    setIsSaving(true);
    setSaveError(null);
    try {
      const { firstName, middleName, lastName } = createContactFromFullNameSchema.parse({
        fullName: fullName.trim(),
      });
      const contact = await createContactMutation.mutateAsync({
        firstName,
        ...(middleName ? { middleName } : {}),
        ...(lastName ? { lastName } : {}),
        ...toContactFields(details, defaultPrefix),
      });
      captureEvent("contacts:contact_create");
      return photo ? await savePhoto(contact, photo) : contact;
    } catch (error) {
      setSaveError({
        reason: getUserFacingError(error, tCommon),
        title: t("AddContactModal.CouldNotCreate", { name: fullName.trim() }),
      });
      setIsSaving(false);
      return null;
    }
  };

  return { finishSaving: () => setIsSaving(false), isSaving, save, saveError };
}
