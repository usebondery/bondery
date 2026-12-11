"use client";

import { ExternalLink, ModalFooter, NumberedSteps } from "@bondery/mantine-next";
import { Alert, Divider, Paper, Stack, Text } from "@mantine/core";
import { IconArrowLeft, IconFileZip } from "@tabler/icons-react";
import { useCommonTranslations } from "@/lib/i18n/generated/hooks";

interface LinkedInImportInstructionsStepProps {
  actionLabel: string;
  backLabel: string;
  cancelLabel?: string;
  filesAlertDescriptionPrefix: string;
  filesAlertDescriptionSuffix: string;
  filesAlertFileConnectionsBold: string;
  filesAlertTitle: string;
  instructionStep1LinkHref: string;
  instructionStep1LinkLabel: string;
  instructionStep1Prefix: string;
  instructionsTitle: string;
  isOnboardingFlow: boolean;
  numberedSteps: Array<{ number: number; text: string }>;
  onAction: () => void;
  onBack: () => void;
  onCancel?: () => void;
}

export function LinkedInImportInstructionsStep({
  instructionsTitle,
  instructionStep1Prefix,
  instructionStep1LinkLabel,
  instructionStep1LinkHref,
  numberedSteps,
  filesAlertTitle,
  filesAlertDescriptionPrefix,
  filesAlertFileConnectionsBold,
  filesAlertDescriptionSuffix,
  backLabel,
  actionLabel,
  cancelLabel,
  isOnboardingFlow,
  onBack,
  onAction,
  onCancel,
}: LinkedInImportInstructionsStepProps) {
  const tCommon = useCommonTranslations("a11y");
  return (
    <Stack gap="md">
      <Paper p="md" radius="md" withBorder>
        <Stack gap="sm">
          <Text fw={600} size="sm" ta="center">
            {instructionsTitle}
          </Text>
          <Divider />
          <NumberedSteps
            steps={[
              {
                content: (
                  <Text size="sm">
                    {instructionStep1Prefix}{" "}
                    <ExternalLink
                      href={instructionStep1LinkHref}
                      newTabLabel={tCommon("opensInNewTab")}
                      showFavicon={false}
                    >
                      {instructionStep1LinkLabel}
                    </ExternalLink>
                  </Text>
                ),
                id: "open-export-page",
              },
              ...numberedSteps.map(({ number, text: stepText }) => ({
                content: stepText,
                id: stepText,
                number,
              })),
            ]}
          />
        </Stack>
      </Paper>

      <Alert color="blue" title={filesAlertTitle} variant="light">
        <Text size="sm">
          {filesAlertDescriptionPrefix}{" "}
          <Text component="span" fw={700}>
            {filesAlertFileConnectionsBold}
          </Text>
          . {filesAlertDescriptionSuffix}
        </Text>
      </Alert>

      <ModalFooter
        backLabel={backLabel}
        backLeftSection={<IconArrowLeft size={16} />}
        onBack={onBack}
        {...(isOnboardingFlow
          ? {
              actionLabel,
              cancelLabel,
              onAction,
              onCancel,
            }
          : {
              actionLabel,
              actionLeftSection: <IconFileZip size={16} />,
              onAction,
            })}
      />
    </Stack>
  );
}
