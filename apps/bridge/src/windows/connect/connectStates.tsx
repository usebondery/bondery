import { Stack, Text } from "@mantine/core";
import type { ReactNode, Ref } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { Announce } from "../main/setupContext";
import {
  MutedText,
  PrimaryButton,
  SecondaryButton,
  SetupHeading,
  SetupState,
} from "../main/setupParts";
import { SignInNote } from "./SignInNote";

interface StateProps {
  titleRef: Ref<HTMLHeadingElement>;
}

/** A title, a text, one primary and at most one secondary button. */
function ChoiceState({
  after,
  children,
  primary,
  secondary,
  title,
  titleRef,
  waiting = false,
}: StateProps & {
  after?: ReactNode;
  children?: ReactNode;
  primary: [label: string, run: () => void];
  secondary?: [label: string, run: () => void];
  title: string;
  /** The action is in another window, so no button is filled. */
  waiting?: boolean;
}) {
  return (
    <SetupState>
      <SetupHeading title={title} titleRef={titleRef}>
        {children}
      </SetupHeading>
      <Stack gap="xs">
        <PrimaryButton onClick={primary[1]} variant={waiting ? "default" : "filled"}>
          {primary[0]}
        </PrimaryButton>
        {secondary ? (
          <SecondaryButton onClick={secondary[1]}>{secondary[0]}</SecondaryButton>
        ) : null}
      </Stack>
      {after}
    </SetupState>
  );
}

export function WaitingForLinkedIn({
  onCancel,
  onSetPassword,
  onShowWindow,
  ...state
}: StateProps & { onCancel: () => void; onSetPassword: () => void; onShowWindow: () => void }) {
  const t = useBridgeTranslations();
  return (
    <ChoiceState
      {...state}
      after={
        <Stack gap="xs">
          <MutedText size="sm">{t("Connect.Expect")}</MutedText>
          <SignInNote onSetPassword={onSetPassword} />
        </Stack>
      }
      primary={[t("Connect.ShowWindow"), onShowWindow]}
      secondary={[t("Connect.Cancel"), onCancel]}
      title={t("Connect.Title")}
      waiting={true}
    >
      <Text>{t("Connect.Waiting")}</Text>
      <Announce text={t("Connect.Waiting")} />
    </ChoiceState>
  );
}

export function WrongAccount({
  newName,
  oldName,
  onStay,
  onSwitch,
  ...state
}: StateProps & { newName: string; oldName: string; onStay: () => void; onSwitch: () => void }) {
  const t = useBridgeTranslations();
  return (
    <ChoiceState
      {...state}
      primary={[t("Connect.WrongStay", { oldName }), onStay]}
      secondary={[t("Connect.WrongSwitch", { newName }), onSwitch]}
      title={t("Connect.WrongTitle")}
    >
      <Text>{t("Connect.WrongBody", { newName, oldName })}</Text>
      <MutedText size="sm">{t("Connect.WrongHelp", { newName })}</MutedText>
    </ChoiceState>
  );
}

export function ConnectedElsewhere({
  computer,
  onConnectHere,
  onNotNow,
  ...state
}: StateProps & { computer: string; onConnectHere: () => void; onNotNow: () => void }) {
  const t = useBridgeTranslations();
  return (
    <ChoiceState
      {...state}
      primary={[t("Connect.NotNow"), onNotNow]}
      secondary={[t("Connect.ElsewhereHere"), onConnectHere]}
      title={t("Connect.Title")}
    >
      <Text>{t("Connect.ElsewhereBody", { computer })}</Text>
    </ChoiceState>
  );
}

export function Connected({
  onDone,
  statusLine,
  ...state
}: StateProps & { onDone: () => void; statusLine: string }) {
  const t = useBridgeTranslations();
  return (
    <ChoiceState {...state} primary={[t("Done.Done"), onDone]} title={t("Connect.Title")}>
      <Text>{statusLine}</Text>
    </ChoiceState>
  );
}
