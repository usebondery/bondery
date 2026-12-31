"use client";

import { detachPromise } from "@bondery/helpers/async";
import { PhotoButton } from "@bondery/mantine-next";
import { IconCrop, IconTrash, IconUpload } from "@tabler/icons-react";
import { useContactPhotoUploadTranslations } from "@/lib/i18n/generated/hooks";
import { useContactPhotoActions } from "../../hooks/useContactPhotoActions";
import { ContactAvatar } from "./ContactAvatar";
import classes from "./ContactPhotoButton.module.css";

const styles = {
  avatar: classes["avatar"] ?? "",
};

const ROUND = { borderRadius: "100%" };

interface ContactPhotoButtonProps {
  avatarUrl: string | null;
  contactId: string;
  contactName: string;
  firstName?: string | null;
  isMyselfContact?: boolean;
  lastName?: string | null;
}

/** The photo of a person, with the actions to upload, adjust and remove it. */
export function ContactPhotoButton({
  avatarUrl,
  contactName,
  contactId,
  firstName,
  lastName,
  isMyselfContact,
}: ContactPhotoButtonProps) {
  const t = useContactPhotoUploadTranslations();
  const { adjustPhoto, choosePhoto, fitFile, removePhoto } = useContactPhotoActions(
    contactId,
    isMyselfContact === true,
  );

  const avatarProps = { avatarUrl, contactName, firstName, lastName, style: ROUND };

  return (
    <PhotoButton
      actionGroups={[
        [
          {
            icon: <IconUpload size={16} />,
            key: "upload",
            label: t("UploadNewPhoto"),
            onClick: choosePhoto,
          },
          {
            icon: <IconCrop size={16} />,
            key: "adjust",
            label: t("AdjustPhoto"),
            onClick: () => {
              if (avatarUrl) {
                detachPromise(adjustPhoto(avatarUrl));
              }
            },
          },
        ],
        [
          {
            color: "red",
            icon: <IconTrash size={16} />,
            key: "remove",
            label: t("RemovePhoto"),
            onClick: removePhoto,
          },
        ],
      ]}
      hasPhoto={avatarUrl !== null}
      label={t(avatarUrl ? "ChangePhotoOf" : "UploadPhotoOf", { name: contactName })}
      onFileDrop={(file) => detachPromise(fitFile(file))}
      onUpload={choosePhoto}
      sheetPreview={<ContactAvatar {...avatarProps} size={144} />}
      sheetTitle={t("SheetTitle")}
    >
      <ContactAvatar {...avatarProps} className={styles.avatar} size={128} />
    </PhotoButton>
  );
}
