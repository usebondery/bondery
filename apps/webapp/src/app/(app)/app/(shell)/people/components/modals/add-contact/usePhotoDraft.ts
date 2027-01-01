"use client";

import { useState } from "react";
import { usePhotoFit } from "@/components/photo/usePhotoFit";
import { useContactPhotoUploadTranslations } from "@/lib/i18n/generated/hooks";
import { type AddContactPhoto, getAddContactDraft, updateAddContactDraft } from "./addContactDraft";

/** The photo of a person who does not exist yet. It is uploaded after the create. */
export function usePhotoDraft(modalId: string) {
  const t = useContactPhotoUploadTranslations();
  const [photo, setPhotoState] = useState(() => getAddContactDraft(modalId).photo);

  const setPhoto = (next: AddContactPhoto | null) => {
    updateAddContactDraft(modalId, { photo: next });
    setPhotoState(next);
  };

  const { choosePhoto, fitFile } = usePhotoFit({
    actionLabel: t("UsePhoto"),
    onSave: async (file, source) => {
      setPhoto({ file, previewUrl: URL.createObjectURL(file), source });
    },
  });

  return { choosePhoto, fitFile, photo, setPhoto };
}
