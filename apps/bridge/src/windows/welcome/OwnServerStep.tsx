import { Stack, TextInput } from "@mantine/core";
import { useWindowEvent } from "@mantine/hooks";
import { IconServer2 } from "@tabler/icons-react";
import { type RefObject, useRef } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import setupClasses from "../main/setup.module.css";
import { Announce } from "../main/setupContext";
import {
  ErrorAlert,
  PrimaryButton,
  SecondaryButton,
  SetupHeading,
  SetupState,
} from "../main/setupParts";
import { type SignInError, signInError } from "./signInError";
import { type Arrival, useSignInFocus } from "./useSignInFocus";

interface OwnServerStepProps {
  address: string;
  arrival: Arrival;
  checking: boolean;
  errorCode: string | null;
  host: string;
  onAddress: (value: string) => void;
  onBack: () => void;
  onCancel: () => void;
  onSignIn: (address: string) => void;
  onUpdate: () => void;
}

/** Sign in to a server whose address the user types. */
function OwnServerStep(props: OwnServerStepProps) {
  const { address, checking, errorCode, host, onBack, onCancel, onSignIn } = props;
  const t = useBridgeTranslations();
  const error =
    errorCode === null ? null : signInError(t, errorCode, "own", host || address.trim());
  const refs = useOwnServerFocus(props, error);

  // An open list takes its own Escape.
  useWindowEvent("keydown", (event) => {
    if (event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      (checking ? onCancel : onBack)();
    }
  });

  return (
    <SetupState signIn={true}>
      <SetupHeading title={t("Welcome.UseOwnServer")} titleRef={null} />
      {checking ? <Announce text={t("Welcome.Checking", { host: host || address })} /> : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSignIn(address.trim());
        }}
      >
        <Stack gap="lg">
          <AddressField error={error} fieldRef={refs.field} {...props} />
          <OwnServerActions error={error} primaryRef={refs.primary} {...props} {...refs} />
        </Stack>
      </form>
    </SetupState>
  );
}

function useOwnServerFocus(
  { arrival, checking, errorCode }: OwnServerStepProps,
  error: SignInError | null,
) {
  const field = useRef<HTMLInputElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const secondary = useRef<HTMLButtonElement>(null);
  useSignInFocus({
    arrival,
    checking,
    errorCode,
    errorTarget: error?.place === "field" ? field : primary,
    home: field,
    primary,
    secondary,
  });
  return { field, primary, secondary };
}

function AddressField({
  address,
  checking,
  error,
  fieldRef,
  onAddress,
}: OwnServerStepProps & {
  error: SignInError | null;
  fieldRef: RefObject<HTMLInputElement | null>;
}) {
  const t = useBridgeTranslations();
  const fieldError = error?.place === "field" ? error.text : undefined;
  return (
    <TextInput
      autoCapitalize="off"
      autoCorrect="off"
      classNames={{
        description: setupClasses["fieldDescription"] ?? "",
        error: setupClasses["fieldError"] ?? "",
      }}
      description={fieldError ? undefined : t("Welcome.ServerHelp")}
      dir="ltr"
      error={fieldError}
      inputMode="url"
      label={t("Welcome.ServerLabel")}
      leftSection={<IconServer2 size={18} />}
      onChange={(event) => onAddress(event.currentTarget.value)}
      // A filled address keeps the caret at its end.
      onFocus={(event) => {
        const { length } = event.currentTarget.value;
        event.currentTarget.setSelectionRange(length, length);
      }}
      placeholder={t("Welcome.ServerPlaceholder")}
      readOnly={checking}
      ref={fieldRef}
      size="md"
      spellCheck={false}
      value={address}
    />
  );
}

function OwnServerActions({
  address,
  checking,
  error,
  onBack,
  onCancel,
  onUpdate,
  primaryRef,
  secondary,
}: OwnServerStepProps & {
  error: SignInError | null;
  primaryRef: RefObject<HTMLButtonElement | null>;
  secondary: RefObject<HTMLButtonElement | null>;
}) {
  const t = useBridgeTranslations();
  return (
    <Stack gap="xs">
      {error?.place === "alert" ? <ErrorAlert>{error.text}</ErrorAlert> : null}
      {error?.update ? (
        <PrimaryButton key="update" onClick={onUpdate} ref={primaryRef}>
          {t("Welcome.UpdateBridge")}
        </PrimaryButton>
      ) : (
        <PrimaryButton
          disabledReason={address.trim().length === 0 ? t("Welcome.ServerMissing") : null}
          key="continue"
          loading={checking}
          ref={primaryRef}
          type="submit"
        >
          {t("Welcome.Continue")}
        </PrimaryButton>
      )}
      <SecondaryButton onClick={checking ? onCancel : onBack} ref={secondary}>
        {checking ? t("Welcome.Cancel") : t("Welcome.Back")}
      </SecondaryButton>
    </Stack>
  );
}

export type { OwnServerStepProps };
export { OwnServerStep };
