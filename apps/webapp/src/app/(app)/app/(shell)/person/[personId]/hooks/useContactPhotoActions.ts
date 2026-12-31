"use client";

import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate, loadImage } from "@bondery/mantine-next";
import { useFileDialog } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import { openFitPhotoModal } from "@/components/photo/openFitPhotoModal";
import { openRemovePhotoModal } from "@/components/photo/openRemovePhotoModal";
import { readPhotoFile, savedPhotoCropUrl } from "@/components/photo/readPhoto";
import {
  useCommonTranslations,
  useContactPhotoUploadTranslations,
} from "@/lib/i18n/generated/hooks";
import { AVATAR_UPLOAD } from "@/lib/platform/config";
import {
  useDeleteContactPhotoMutation,
  useUploadContactPhotoMutation,
} from "@/lib/query/hooks/useContactMutations";

/** What the user can do with the photo of a person. Each failure shows a notification. */
export function useContactPhotoActions(contactId: string, isMyselfContact: boolean) {
  const t = useContactPhotoUploadTranslations();
  const tCommon = useCommonTranslations();
  const uploadMutation = useUploadContactPhotoMutation(contactId, {
    syncSettings: isMyselfContact,
  });
  const deleteMutation = useDeleteContactPhotoMutation(contactId, {
    syncSettings: isMyselfContact,
  });

  const savePhoto = async (file: File) => {
    await uploadMutation.mutateAsync(file);
  };

  const fitFile = async (file: File) => {
    const imageUrl = await readPhotoFile(file);
    if (!imageUrl) {
      notifications.show(
        errorNotificationTemplate({
          description: t("CouldNotOpenDescription"),
          title: t("CouldNotOpen"),
        }),
      );
      return;
    }
    openFitPhotoModal({
      imageUrl,
      onClose: () => URL.revokeObjectURL(imageUrl),
      onSave: savePhoto,
    });
  };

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

  const fileDialog = useFileDialog({
    accept: AVATAR_UPLOAD.allowedMimeTypes.join(","),
    multiple: false,
    onChange: (files) => {
      const file = files?.[0];
      if (file) {
        detachPromise(fitFile(file));
      }
    },
    resetOnOpen: true,
  });

  const removePhoto = () =>
    openRemovePhotoModal({
      onRemove: async () => {
        await deleteMutation.mutateAsync();
      },
    });

  return { adjustPhoto, choosePhoto: fileDialog.open, fitFile, removePhoto };
}
