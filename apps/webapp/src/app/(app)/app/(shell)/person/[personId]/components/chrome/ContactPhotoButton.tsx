"use client";

import { detachPromise } from "@bondery/helpers/async";
import { EditablePhoto } from "@/components/photo/EditablePhoto";
import { getAvatarColorFromName } from "@/lib/contacts/avatarColor";
import { useContactPhotoActions } from "../../hooks/useContactPhotoActions";
import classes from "./ContactPhotoButton.module.css";

const styles = {
  avatar: classes["avatar"] ?? "",
};

interface ContactPhotoButtonProps {
  avatarUrl: string | null;
  contactId: string;
  contactName: string;
  firstName?: string | null;
  isMyselfContact?: boolean;
  lastName?: string | null;
}

/** The photo on the page of a person. Each change saves at once. */
export function ContactPhotoButton({
  avatarUrl,
  contactName,
  contactId,
  firstName,
  lastName,
  isMyselfContact,
}: ContactPhotoButtonProps) {
  const { adjustPhoto, choosePhoto, fitFile, removePhoto } = useContactPhotoActions(
    contactId,
    isMyselfContact === true,
  );

  return (
    <EditablePhoto
      className={styles.avatar}
      color={getAvatarColorFromName(firstName, lastName)}
      name={contactName}
      onAdjust={() => {
        if (avatarUrl) {
          detachPromise(adjustPhoto(avatarUrl));
        }
      }}
      onFileDrop={(file) => detachPromise(fitFile(file))}
      onRemove={removePhoto}
      onUpload={choosePhoto}
      photoUrl={avatarUrl}
      size={128}
    />
  );
}
