"use client";

import { ModalTitle } from "@bondery/mantine-next";
import { IconAddressBook } from "@tabler/icons-react";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";

export function CardDavModalTitle({ isRotate }: { isRotate: boolean }) {
  const t = useSettingsPageTranslations("CardDav");

  return (
    <ModalTitle
      icon={<IconAddressBook size={20} stroke={1.5} />}
      text={isRotate ? t("RotateModalTitle") : t("CreateModalTitle")}
    />
  );
}
