"use client";

import { ExternalLink, ModalFooter, NumberedSteps } from "@bondery/mantine-next";
import { Alert, Divider, Paper, Stack, Text } from "@mantine/core";
import { IconArrowLeft, IconFileZip } from "@tabler/icons-react";
import { useCommonTranslations } from "@/lib/i18n/generated/hooks";

interface InstructionStep {
  content: React.ReactNode;
  number: number;
}

interface InstagramImportInstructionsStepProps {
  actionLabel: string;
  backLabel: string;
  cancelLabel?: string;
  filesAlertDescriptionPrefix: string;
  filesAlertDescriptionSuffix: string;
  filesAlertFilesBold: string;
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
  specialStep?: InstructionStep;
}

function byStepNumber(left: { number: number }, right: { number: number }): number {
  return left.number - right.number;
}

export function InstagramImportInstructionsStep({
  instructionsTitle,
  instructionStep1Prefix,
  instructionStep1LinkLabel,
  instructionStep1LinkHref,
  numberedSteps,
  specialStep,
  filesAlertTitle,
  filesAlertDescriptionPrefix,
  filesAlertFilesBold,
  filesAlertDescriptionSuffix,
  backLabel,
  actionLabel,
  cancelLabel,
  isOnboardingFlow,
  onBack,
  onAction,
  onCancel,
}: InstagramImportInstructionsStepProps) {
  const tCommon = useCommonTranslations("a11y");
  // Step 4 is the special step. It sits between 3 and 5, so the steps go in number order.
  const steps = [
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
      number: 1,
    },
    ...numberedSteps.map(({ number, text: stepText }) => ({
      content: stepText,
      id: stepText,
      number,
    })),
    ...(specialStep
      ? [{ content: specialStep.content, id: "special", number: specialStep.number }]
      : []),
  ].sort(byStepNumber);

  return (
    <Stack gap="md">
      <Paper p="md" radius="md" withBorder>
        <Stack gap="sm">
          <Text fw={600} size="sm" ta="center">
            {instructionsTitle}
          </Text>
          <Divider />
          <NumberedSteps steps={steps} />
        </Stack>
      </Paper>

      <Alert color="pink" title={filesAlertTitle} variant="light">
        <Text size="sm">
          {filesAlertDescriptionPrefix}{" "}
          <Text component="span" fw={700}>
            {filesAlertFilesBold}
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
