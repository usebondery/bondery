"use client";

import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate } from "@bondery/mantine-next";
import { useFileDialog } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import { useContactPhotoUploadTranslations } from "@/lib/i18n/generated/hooks";
import { AVATAR_UPLOAD } from "@/lib/platform/config";
import { openFitPhotoModal } from "./openFitPhotoModal";
import { readPhotoFile } from "./readPhoto";

interface UsePhotoFitOptions {
  /** Label of the button that accepts the crop. */
  actionLabel?: string;
  /** Receives the crop, and the file that it comes from. */
  onSave: (photo: File, source: File) => Promise<void>;
}

/** Opens the file picker, then the dialog that fits the photo in a circle. */
export function usePhotoFit({ actionLabel, onSave }: UsePhotoFitOptions) {
  const t = useContactPhotoUploadTranslations();

  const fitFile = async (source: File) => {
    const imageUrl = await readPhotoFile(source);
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
      actionLabel,
      imageUrl,
      onClose: () => URL.revokeObjectURL(imageUrl),
      onSave: (photo) => onSave(photo, source),
    });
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

  return { choosePhoto: fileDialog.open, fitFile };
}
