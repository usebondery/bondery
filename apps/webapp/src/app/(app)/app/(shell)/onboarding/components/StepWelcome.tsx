"use client";

import { ModalFooter } from "@bondery/mantine-next";
import { Center, Stack, Text, Title } from "@mantine/core";
import { useUserSession } from "@/components/shell/UserSessionProvider";
import { useOnboardingTranslations } from "@/lib/i18n/generated/hooks";

interface StepProps {
  onNext: () => void;
}

export function StepWelcome({ onNext }: StepProps) {
  const t = useOnboardingTranslations("Welcome");
  const { displayName } = useUserSession();

  const firstName = (() => {
    if (!displayName) {
      return null;
    }
    return displayName.split(" ")[0] || null;
  })();

  const greeting =
    firstName !== null && firstName !== undefined
      ? t("TitleWithName", { name: firstName })
      : t("TitleGeneric");

  return (
    <>
      <Center mih={200}>
        <Stack align="center" gap="lg" maw={400}>
          <Title order={2} ta="center">
            {greeting}
          </Title>
          <Text c="dimmed" size="sm" ta="center">
            {t("Subtitle")}
          </Text>
        </Stack>
      </Center>
      <ModalFooter actionLabel={t("LetsGo")} onAction={onNext} />
    </>
  );
}
