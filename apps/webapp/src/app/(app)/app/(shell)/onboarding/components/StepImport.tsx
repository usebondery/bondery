"use client";

import { ModalFooter } from "@bondery/mantine-next";
import type { ImportFollowupPlatform } from "@bondery/schemas";
import { Card, Center, SimpleGrid, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { IconBrandInstagram, IconBrandLinkedin, IconCheck } from "@tabler/icons-react";
import { useState } from "react";
import { openInstagramImportModal } from "@/app/(app)/app/(shell)/settings/components/modals/openInstagramImportModal";
import { openLinkedInImportModal } from "@/app/(app)/app/(shell)/settings/components/modals/openLinkedInImportModal";
import { useOnboardingTranslations } from "@/lib/i18n/generated/hooks";

interface StepProps {
  isCompleting: boolean;
  onAwaitingExportFromModal: (platform: ImportFollowupPlatform) => void | Promise<void>;
  onComplete: () => void;

  onSkipImport: () => void;
}

interface ImportStats {
  imported: number;

  skipped: number;

  updated: number;
}

export function StepImport({
  isCompleting,
  onComplete,

  onSkipImport,

  onAwaitingExportFromModal,
}: StepProps) {
  const t = useOnboardingTranslations("Import");

  const [importResult, setImportResult] = useState<ImportStats | null>(null);

  const handleImportSuccess = (stats: ImportStats) => {
    setImportResult(stats);
  };

  const openLinkedIn = () => {
    openLinkedInImportModal({
      onAwaitingExport: () => onAwaitingExportFromModal("linkedin"),
      onSuccess: handleImportSuccess,
      showNavigationProgress: false,
    });
  };
  const openInstagram = () => {
    openInstagramImportModal({
      onAwaitingExport: () => onAwaitingExportFromModal("instagram"),
      onSuccess: handleImportSuccess,
      showNavigationProgress: false,
    });
  };
  if (importResult) {
    return (
      <Stack gap="lg">
        <Center>
          <ThemeIcon color="green" radius="xl" size={64} variant="light">
            <IconCheck size={36} stroke={1.5} />
          </ThemeIcon>
        </Center>

        <Title order={3} ta="center">
          {t("SuccessTitle")}
        </Title>

        <Text c="dimmed" size="sm" ta="center">
          {t("SuccessDescription", {
            imported: importResult.imported,

            skipped: importResult.skipped,

            updated: importResult.updated,
          })}
        </Text>

        <ModalFooter
          actionLabel={t("Finish")}
          actionLoading={isCompleting}
          mt={0}
          onAction={onComplete}
        />
      </Stack>
    );
  }

  return (
    <Stack gap="md">
      <Title order={3} ta="center">
        {t("Title")}
      </Title>

      <Text c="dimmed" size="sm" ta="center">
        {t("Description")}
      </Text>

      <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="md">
        <Card
          className="button-scale-effect"
          onClick={openLinkedIn}
          padding="lg"
          radius="md"
          style={{ cursor: "pointer" }}
          withBorder
        >
          <Stack align="center" gap="sm">
            <IconBrandLinkedin color="var(--mantine-color-blue-6)" size={36} stroke={1.5} />

            <Text fw={600} size="sm" ta="center">
              {t("LinkedIn")}
            </Text>

            <Text c="dimmed" size="xs" ta="center">
              {t("LinkedInDescription")}
            </Text>
          </Stack>
        </Card>

        <Card
          className="button-scale-effect"
          onClick={openInstagram}
          padding="lg"
          radius="md"
          style={{ cursor: "pointer" }}
          withBorder
        >
          <Stack align="center" gap="sm">
            <IconBrandInstagram color="var(--mantine-color-pink-6)" size={36} stroke={1.5} />

            <Text fw={600} size="sm" ta="center">
              {t("Instagram")}
            </Text>

            <Text c="dimmed" size="xs" ta="center">
              {t("InstagramDescription")}
            </Text>
          </Stack>
        </Card>
      </SimpleGrid>

      <ModalFooter
        cancelDisabled={isCompleting}
        cancelLabel={t("SkipImport")}
        mt={0}
        onCancel={onSkipImport}
      />
    </Stack>
  );
}
