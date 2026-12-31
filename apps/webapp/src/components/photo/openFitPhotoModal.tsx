"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import {
  cropImage,
  errorNotificationTemplate,
  type ImageCrop,
  ImageCropper,
  ModalFooter,
  ModalTitle,
} from "@bondery/mantine-next";
import { Stack } from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { IconCrop } from "@tabler/icons-react";
import { useState } from "react";
import {
  useCommonTranslations,
  useContactPhotoUploadTranslations,
} from "@/lib/i18n/generated/hooks";
import { createModalId, useModalDismiss } from "@/lib/modals";

/** The API stores a smaller copy. This leaves it enough detail to work with. */
const UPLOAD_MAX_EDGE = 1024;

interface OpenFitPhotoModalOptions {
  /** "Save photo" by default. */
  actionLabel?: string;
  imageUrl: string;
  onClose?: () => void;
  onSave: (file: File) => Promise<void>;
}

function FitPhotoModalTitle() {
  const t = useContactPhotoUploadTranslations();
  return <ModalTitle icon={<IconCrop size={20} stroke={1.5} />} text={t("FitTitle")} />;
}

function FitPhotoModalBody({
  actionLabel,
  imageUrl,
  modalId,
  onSave,
}: OpenFitPhotoModalOptions & { modalId: string }) {
  const t = useContactPhotoUploadTranslations();
  const tCommon = useCommonTranslations();
  const [crop, setCrop] = useState<ImageCrop | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const { closeModal } = useModalDismiss(modalId, isSaving);

  const handleSave = async () => {
    if (!crop || isSaving) {
      return;
    }
    setIsSaving(true);
    try {
      const photo = await cropImage(imageUrl, crop, { maxEdge: UPLOAD_MAX_EDGE });
      await onSave(new File([photo], "photo.jpg", { type: photo.type }));
      closeModal();
    } catch (error) {
      // The dialog stays open, so the position and the zoom are not lost.
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("CouldNotSave"),
        }),
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Stack gap="md">
      <ImageCropper
        disabled={isSaving}
        imageUrl={imageUrl}
        labels={{ area: t("CropArea"), rotate: t("Rotate"), zoom: t("Zoom") }}
        onCropChange={setCrop}
      />
      <ModalFooter
        actionDisabled={!crop || isSaving}
        actionLabel={actionLabel ?? t("SavePhoto")}
        actionLoading={isSaving}
        cancelDisabled={isSaving}
        cancelLabel={tCommon("actions.cancel")}
        mt={0}
        onAction={() => detachPromise(handleSave())}
        onCancel={closeModal}
      />
    </Stack>
  );
}

/** Fits a photo in the circle of an avatar, then saves the crop. */
export function openFitPhotoModal(options: OpenFitPhotoModalOptions) {
  const modalId = createModalId("fit-photo");

  modals.open({
    children: <FitPhotoModalBody {...options} modalId={modalId} />,
    modalId,
    onClose: options.onClose,
    title: <FitPhotoModalTitle />,
  });
}
