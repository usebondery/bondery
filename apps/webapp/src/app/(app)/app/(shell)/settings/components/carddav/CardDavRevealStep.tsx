"use client";

import { MODAL_SCROLL_MAX_HEIGHT, ModalFooter } from "@bondery/mantine-next";
import type { CarddavCredentials } from "@bondery/schemas";
import { Box, Stack } from "@mantine/core";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { CardDavPlatformTabs } from "./CardDavPlatformTabs";

interface CardDavRevealStepProps {
  credentials: CarddavCredentials;
  onContinue: () => void;
}

/**
 * The one place the device password, the setup profile and the DAVx⁵ link exist.
 * The parent drops the credentials when the reader continues, so none of them can come back.
 *
 * The step is capped at the modal scroll height: the tab list and the footer stay fixed and
 * only the open tab panel scrolls, so the modal body never grows a second scrollbar.
 */
export function CardDavRevealStep({ credentials, onContinue }: CardDavRevealStepProps) {
  const t = useSettingsPageTranslations("CardDav");

  return (
    <Stack gap="md" mah={MODAL_SCROLL_MAX_HEIGHT}>
      <Box style={{ display: "flex", flex: "1 1 auto", flexDirection: "column", minHeight: 0 }}>
        <CardDavPlatformTabs credentials={credentials} maxHeight="100%" />
      </Box>
      <ModalFooter actionLabel={t("ContinueButton")} mt={0} onAction={onContinue} />
    </Stack>
  );
}
