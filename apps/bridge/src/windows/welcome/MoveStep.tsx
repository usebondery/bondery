import { List, Stack, Text } from "@mantine/core";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { PrimaryButton, SecondaryButton, SetupHeading, SetupState } from "../main/setupParts";
import { useFocusOnOpen } from "../useFocusOnOpen";

export interface MoveStepProps {
  onContinueWithoutMove: () => void;
  onOpenApplications: () => void;
}

/** macOS only: move the app to Applications before sign-in. */
export function MoveStep({ onContinueWithoutMove, onOpenApplications }: MoveStepProps) {
  const t = useBridgeTranslations();
  const title = useFocusOnOpen<HTMLHeadingElement>("move");

  return (
    <SetupState>
      <SetupHeading title={t("Welcome.MoveTitle")} titleRef={title}>
        <Text>{t("Welcome.MoveWhy")}</Text>
      </SetupHeading>
      <List spacing="xs" type="ordered" withPadding={true}>
        <List.Item>{t("Welcome.MoveStepQuit")}</List.Item>
        <List.Item>{t("Welcome.MoveStepDrag")}</List.Item>
        <List.Item>{t("Welcome.MoveStepOpen")}</List.Item>
      </List>
      <Stack gap="xs">
        <PrimaryButton onClick={onOpenApplications}>{t("Welcome.MoveOpen")}</PrimaryButton>
        <SecondaryButton onClick={onContinueWithoutMove}>
          {t("Welcome.MoveContinue")}
        </SecondaryButton>
      </Stack>
    </SetupState>
  );
}
