"use client";

import { ModalTitle } from "@bondery/mantine-next";
import { IconAddressBook } from "@tabler/icons-react";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";

interface CardDavModalTitleProps {
  /** The dialog replaces the password of a device that is already connected. */
  isRotate: boolean;
}

export function CardDavModalTitle({ isRotate }: CardDavModalTitleProps) {
  const t = useSettingsPageTranslations("CardDav");

  return (
    <ModalTitle
      icon={<IconAddressBook size={20} stroke={1.5} />}
      text={isRotate ? t("RotateTooltip") : t("CreateModalTitle")}
    />
  );
}
