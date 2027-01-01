"use client";

import { errorNotificationTemplate, loadImage } from "@bondery/mantine-next";
import { notifications } from "@mantine/notifications";
import { openFitPhotoModal } from "@/components/photo/openFitPhotoModal";
import { openRemovePhotoModal } from "@/components/photo/openRemovePhotoModal";
import { savedPhotoCropUrl } from "@/components/photo/readPhoto";
import { usePhotoFit } from "@/components/photo/usePhotoFit";
import {
  useCommonTranslations,
  useContactPhotoUploadTranslations,
} from "@/lib/i18n/generated/hooks";
import {
  useDeleteContactPhotoMutation,
  useUploadContactPhotoMutation,
} from "@/lib/query/hooks/useContactMutations";

/** What the user can do with the photo of a person. Each failure shows a notification. */
export function useContactPhotoActions(contactId: string, isMyselfContact: boolean) {
  const t = useContactPhotoUploadTranslations();
  const tCommon = useCommonTranslations();
  const uploadMutation = useUploadContactPhotoMutation({
    syncSettings: isMyselfContact,
  });
  const deleteMutation = useDeleteContactPhotoMutation(contactId, {
    syncSettings: isMyselfContact,
  });

  const savePhoto = async (file: File) => {
    await uploadMutation.mutateAsync({ contactId, file });
  };

  const { choosePhoto, fitFile } = usePhotoFit({ onSave: savePhoto });

  const adjustPhoto = async (savedUrl: string) => {
    const imageUrl = savedPhotoCropUrl(savedUrl);
    try {
      await loadImage(imageUrl);
    } catch {
      notifications.show(
        errorNotificationTemplate({
          description: tCommon("feedback.tryAgain"),
          title: t("CouldNotLoad"),
        }),
      );
      return;
    }
    openFitPhotoModal({ imageUrl, onSave: savePhoto });
  };

  const removePhoto = () =>
    openRemovePhotoModal({
      onRemove: async () => {
        await deleteMutation.mutateAsync();
      },
    });

  return { adjustPhoto, choosePhoto, fitFile, removePhoto };
}
