"use client";

import { ModalTitle } from "@bondery/mantine-next";
import { IconDeviceDesktopDown, IconDeviceMobileDown } from "@tabler/icons-react";
import { useInstallPlatform } from "@/hooks/useInstallPlatform";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";

export function PwaInstallModalTitle() {
  const t = useSettingsPageTranslations("Navigation");
  const DeviceIcon =
    useInstallPlatform() === "desktop" ? IconDeviceDesktopDown : IconDeviceMobileDown;
  return <ModalTitle icon={<DeviceIcon size={20} stroke={1.5} />} text={t("InstallApp")} />;
}
