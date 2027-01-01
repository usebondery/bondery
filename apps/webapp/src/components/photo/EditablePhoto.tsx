"use client";

import { PhotoAvatar, PhotoButton } from "@bondery/mantine-next";
import type { MantineColor } from "@mantine/core";
import { IconCrop, IconTrash, IconUpload } from "@tabler/icons-react";
import { useContactPhotoUploadTranslations } from "@/lib/i18n/generated/hooks";

interface EditablePhotoProps {
  className?: string;
  /** Color behind the initials. */
  color?: MantineColor;
  disabled?: boolean;
  /** Empty until the user typed a name. */
  name: string;
  onAdjust: () => void;
  onFileDrop: (file: File) => void;
  onRemove: () => void;
  onUpload: () => void;
  photoUrl: string | null;
  size: number;
}

/** The photo or initials of a person, with the actions to upload, adjust and remove the photo. */
export function EditablePhoto({
  className,
  color,
  disabled,
  name,
  onAdjust,
  onFileDrop,
  onRemove,
  onUpload,
  photoUrl,
  size,
}: EditablePhotoProps) {
  const t = useContactPhotoUploadTranslations();
  const avatarProps = { color, name, radius: "50%", src: photoUrl };

  const resolveLabel = () => {
    if (!name) {
      return t(photoUrl ? "ChangePhoto" : "UploadNewPhoto");
    }
    return t(photoUrl ? "ChangePhotoOf" : "UploadPhotoOf", { name });
  };

  return (
    <PhotoButton
      actionGroups={[
        [
          {
            icon: <IconUpload size={16} />,
            key: "upload",
            label: t("UploadNewPhoto"),
            onClick: onUpload,
          },
          {
            icon: <IconCrop size={16} />,
            key: "adjust",
            label: t("AdjustPhoto"),
            onClick: onAdjust,
          },
        ],
        [
          {
            color: "red",
            icon: <IconTrash size={16} />,
            key: "remove",
            label: t("RemovePhoto"),
            onClick: onRemove,
          },
        ],
      ]}
      disabled={disabled}
      hasPhoto={photoUrl !== null}
      label={resolveLabel()}
      onFileDrop={onFileDrop}
      onUpload={onUpload}
      sheetPreview={<PhotoAvatar {...avatarProps} size={144} />}
      sheetTitle={t("SheetTitle")}
    >
      <PhotoAvatar {...avatarProps} className={className} size={size} />
    </PhotoButton>
  );
}
