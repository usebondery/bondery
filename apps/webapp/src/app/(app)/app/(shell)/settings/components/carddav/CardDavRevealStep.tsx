"use client";

import { ModalFooter } from "@bondery/mantine-next";
import type { CarddavCredentials } from "@bondery/schemas";
import { Alert, Stack } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { CardDavPlatformTabs } from "./CardDavPlatformTabs";

interface CardDavRevealStepProps {
  credentials: CarddavCredentials;
  onContinue: () => void;
}

/**
 * The one place the device password, the setup profile, the DAVx⁵ link and the QR code exist.
 * The parent drops the credentials when the reader continues, so none of them can come back.
 */
export function CardDavRevealStep({ credentials, onContinue }: CardDavRevealStepProps) {
  const t = useSettingsPageTranslations("CardDav");

  return (
    <Stack gap="md">
      <Alert color="yellow" icon={<IconAlertTriangle size={16} />} title={t("RevealAlertTitle")}>
        {t("RevealAlertDescription")}
      </Alert>
      <CardDavPlatformTabs credentials={credentials} />
      <ModalFooter actionLabel={t("ContinueButton")} onAction={onContinue} />
    </Stack>
  );
}
