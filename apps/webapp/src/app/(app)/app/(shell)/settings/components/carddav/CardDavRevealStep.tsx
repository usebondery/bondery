"use client";

import { ModalFooter, ModalScrollLayout } from "@bondery/mantine-next";
import type { CarddavCredentials } from "@bondery/schemas";
import { Stack } from "@mantine/core";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { CardDavPlatformTabs } from "./CardDavPlatformTabs";

interface CardDavRevealStepProps {
  credentials: CarddavCredentials;
  onContinue: () => void;
}

/**
 * The one place the device password, the setup profile and the DAVx⁵ link exist.
 * The parent drops the credentials when the reader continues, so none of them can come back.
 */
export function CardDavRevealStep({ credentials, onContinue }: CardDavRevealStepProps) {
  const t = useSettingsPageTranslations("CardDav");

  return (
    <ModalScrollLayout
      fitContent
      footer={<ModalFooter actionLabel={t("ContinueButton")} mt={0} onAction={onContinue} />}
    >
      <Stack gap="md">
        <CardDavPlatformTabs credentials={credentials} />
      </Stack>
    </ModalScrollLayout>
  );
}
