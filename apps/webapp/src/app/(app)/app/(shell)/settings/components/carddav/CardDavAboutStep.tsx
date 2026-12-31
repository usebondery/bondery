"use client";

import { ModalFooter, ModalScrollLayout } from "@bondery/mantine-next";
import { Stack, Text, Title } from "@mantine/core";
import { IconArrowRight } from "@tabler/icons-react";
import { useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { CardDavStory } from "./CardDavStory";

interface CardDavAboutStepProps {
  /** True while Bondery checks that the login is recent. */
  isChecking: boolean;
  onClose: () => void;
  onContinue: () => void;
}

/** First step of the CardDAV setup: what the sync does, and that a delete syncs too. */
export function CardDavAboutStep({ isChecking, onClose, onContinue }: CardDavAboutStepProps) {
  const t = useSettingsPageTranslations("CardDav");
  const tApiKeys = useSettingsPageTranslations("ApiKeys");

  return (
    <ModalScrollLayout
      footer={
        <ModalFooter
          actionLabel={t("ContinueButton")}
          actionLoading={isChecking}
          actionRightSection={<IconArrowRight size={16} />}
          cancelLabel={tApiKeys("Cancel")}
          mt={0}
          onAction={onContinue}
          onCancel={onClose}
        />
      }
      gap="lg"
    >
      <Stack gap="lg">
        <CardDavStory />
        <Stack gap="xs" ta="center">
          <Title fw={600} order={3} size="h4" textWrap="balance">
            {t("AboutTitle")}
          </Title>
          <Text c="dimmed" size="sm" textWrap="balance">
            {t("AboutDescription")}
          </Text>
          <Text c="dimmed" mt="xs" size="xs" textWrap="balance">
            {t("AboutDeletes")}
          </Text>
        </Stack>
      </Stack>
    </ModalScrollLayout>
  );
}
