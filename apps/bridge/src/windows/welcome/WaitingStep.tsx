import { Stack, Text } from "@mantine/core";
import { IconCheck, IconCopy } from "@tabler/icons-react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { PrimaryButton, SecondaryButton, SetupHeading, SetupState } from "../main/setupParts";
import { useFocusOnOpen } from "../useFocusOnOpen";

export interface WaitingStepProps {
  copied: boolean;
  onCancel: () => void;
  onCopyLink: () => void;
  onOpenBrowser: () => void;
}

/** The sign-in goes on in the browser. No filled button: the next action is not here. */
export function WaitingStep({ copied, onCancel, onCopyLink, onOpenBrowser }: WaitingStepProps) {
  const t = useBridgeTranslations();
  const title = useFocusOnOpen<HTMLHeadingElement>("waiting");
  const CopyIcon = copied ? IconCheck : IconCopy;

  return (
    <SetupState signIn={true}>
      <SetupHeading title={t("Welcome.WaitingTitle")} titleRef={title}>
        <Text>{t("Welcome.WaitingBody")}</Text>
      </SetupHeading>
      <Stack gap="xs">
        <PrimaryButton onClick={onOpenBrowser} variant="default">
          {t("Welcome.OpenBrowser")}
        </PrimaryButton>
        <SecondaryButton
          leftSection={<CopyIcon aria-hidden={true} size={16} />}
          onClick={onCopyLink}
        >
          {t("Welcome.CopyLink")}
        </SecondaryButton>
        <SecondaryButton onClick={onCancel}>{t("Welcome.Cancel")}</SecondaryButton>
        {/* The line has its height before it has its text, so nothing moves. */}
        <Text mih="1.5em" role="status" size="sm" ta="center">
          {copied ? t("Welcome.Copied") : ""}
        </Text>
      </Stack>
    </SetupState>
  );
}
