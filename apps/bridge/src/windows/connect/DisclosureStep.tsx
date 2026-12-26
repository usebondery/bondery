import { Alert, List, Stack, Text, Title } from "@mantine/core";
import { IconAlertTriangle, IconCheck, IconClock } from "@tabler/icons-react";
import { type Ref, useId } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { SetupFooter } from "../main/setupContext";
import { PrimaryButton, SecondaryButton, SetupHeading, SetupState } from "../main/setupParts";
import classes from "./DisclosureStep.module.css";
import { SignInNote } from "./SignInNote";

export interface DisclosureStepProps {
  onContinue: () => void;
  onNotNow: () => void;
  onSetPassword: () => void;
  titleRef: Ref<HTMLHeadingElement>;
}

/** What the connection reads, before the user agrees. The risk stays above the button. */
export function DisclosureStep({
  onContinue,
  onNotNow,
  onSetPassword,
  titleRef,
}: DisclosureStepProps) {
  const t = useBridgeTranslations();
  const riskId = useId();
  // pending legal review
  const risk = t("Connect.Risk");
  const reads = [
    { icon: IconCheck, text: t("Connect.ReadsList") },
    { icon: IconCheck, text: t("Connect.ReadsProfile") },
    { icon: IconClock, text: t("Connect.PaceBody") },
  ];

  return (
    <SetupState gap="md">
      <SetupHeading title={t("Connect.Title")} titleRef={titleRef}>
        <Text>{t("Connect.Lead")}</Text>
      </SetupHeading>
      <Stack gap="xs">
        <Title fw={600} fz="sm" order={2}>
          {t("Connect.ReadsTitle")}
        </Title>
        <List className={classes["reads"]} m={0} p={0} size="sm" spacing={4}>
          {reads.map(({ icon: Icon, text }) => (
            <List.Item
              icon={<Icon aria-hidden={true} className={classes["mark"]} size={16} />}
              key={text}
            >
              {text}
            </List.Item>
          ))}
        </List>
      </Stack>
      <SignInNote expect={true} onSetPassword={onSetPassword} />
      <SetupFooter>
        <Stack gap="xs">
          <Alert
            classNames={{ icon: classes["riskIcon"] ?? "", root: classes["risk"] ?? "" }}
            color="orange"
            icon={<IconAlertTriangle aria-hidden={true} size={18} />}
          >
            <Text id={riskId} size="sm">
              {risk}
            </Text>
          </Alert>
          <PrimaryButton aria-describedby={riskId} onClick={onContinue}>
            {t("Connect.Continue")}
          </PrimaryButton>
          <SecondaryButton onClick={onNotNow}>{t("Connect.NotNow")}</SecondaryButton>
        </Stack>
      </SetupFooter>
    </SetupState>
  );
}
