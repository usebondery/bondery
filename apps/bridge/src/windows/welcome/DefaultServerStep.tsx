import { Stack, Text } from "@mantine/core";
import { useRef } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import {
  ErrorAlert,
  PrimaryButton,
  SecondaryButton,
  SetupHeading,
  SetupState,
} from "../main/setupParts";
import { signInError } from "./signInError";
import { type Arrival, useSignInFocus } from "./useSignInFocus";

export interface DefaultServerStepProps {
  arrival: Arrival;
  checking: boolean;
  errorCode: string | null;
  onCancel: () => void;
  onSignIn: () => void;
  onUpdate: () => void;
  onUseOwnServer: () => void;
}

/** Sign in to the server of this build. */
export function DefaultServerStep({
  arrival,
  checking,
  errorCode,
  onCancel,
  onSignIn,
  onUpdate,
  onUseOwnServer,
}: DefaultServerStepProps) {
  const t = useBridgeTranslations();
  const title = useRef<HTMLHeadingElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const secondary = useRef<HTMLButtonElement>(null);
  const error = errorCode === null ? null : signInError(t, errorCode, "default", "");

  useSignInFocus({
    arrival,
    checking,
    errorCode,
    errorTarget: primary,
    home: title,
    primary,
    secondary,
  });

  return (
    <SetupState signIn={true}>
      <SetupHeading title={t("Welcome.Title")} titleRef={title}>
        <Text>{t("Welcome.Body")}</Text>
      </SetupHeading>
      <Stack aria-busy={checking || undefined} gap="xs">
        {error?.place === "alert" ? <ErrorAlert>{error.text}</ErrorAlert> : null}
        <PrimaryButton
          loading={checking}
          onClick={error?.update ? onUpdate : onSignIn}
          ref={primary}
        >
          {error?.update ? t("Welcome.UpdateBridge") : t("Welcome.SignIn")}
        </PrimaryButton>
        <SecondaryButton onClick={checking ? onCancel : onUseOwnServer} ref={secondary}>
          {checking ? t("Welcome.Cancel") : t("Welcome.UseOwnServer")}
        </SecondaryButton>
      </Stack>
    </SetupState>
  );
}
