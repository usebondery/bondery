import { Button, Stack, Text, TextInput, Title } from "@mantine/core";
import { useState } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import type { WelcomeView } from "../../lib/ipc";
import { useFocusOnOpen } from "../useFocusOnOpen";
import { welcomeError } from "./welcomeCopy";

const DEFAULT_SERVER = "https://usebondery.com";

interface WelcomePanelProps {
  copied: boolean;
  onCancel: () => void;
  onCopyLink: () => void;
  onOpenBrowser: () => void;
  onSignIn: (address: string | null) => void;
  onTryAgain: () => void;
  onUpdate: () => void;
  view: WelcomeView | null;
}

function WelcomePanel({
  view,
  copied,
  onSignIn,
  onCancel,
  onOpenBrowser,
  onCopyLink,
  onTryAgain,
  onUpdate,
}: WelcomePanelProps) {
  const t = useBridgeTranslations();
  const phase = view?.phase ?? "idle";
  const headingRef = useFocusOnOpen<HTMLHeadingElement>(phase);
  const [custom, setCustom] = useState(false);
  const [preferDefault, setPreferDefault] = useState(false);
  const [address, setAddress] = useState("");
  const host = view?.host ?? "";

  return (
    <Stack gap="md" p="lg">
      <Title order={1} ref={headingRef} tabIndex={-1}>
        {t("Welcome.Title")}
      </Title>
      {phase === "idle" ? (
        <IdleBody
          address={address}
          custom={custom}
          host={host}
          onAddress={setAddress}
          onCustom={setCustom}
          onPreferDefault={setPreferDefault}
          onSignIn={onSignIn}
          preferDefault={preferDefault}
        />
      ) : null}
      {phase === "checking" ? (
        <Stack gap="sm">
          <Text aria-live="polite" role="status">
            {t("Welcome.Checking", { host })}
          </Text>
          <Button onClick={() => onCancel()} variant="default">
            {t("Welcome.Cancel")}
          </Button>
        </Stack>
      ) : null}
      {phase === "waiting" ? (
        <Stack gap="sm">
          <Text aria-live="polite" role="status">
            {t("Welcome.WaitingBody", { host })}
          </Text>
          <Button onClick={() => onOpenBrowser()}>{t("Welcome.OpenBrowser")}</Button>
          <Button onClick={() => onCopyLink()} variant="default">
            {t("Welcome.CopyLink")}
          </Button>
          {copied ? (
            <Text aria-live="polite" role="status">
              {t("Welcome.Copied")}
            </Text>
          ) : null}
          <Button onClick={() => onCancel()} variant="default">
            {t("Welcome.Cancel")}
          </Button>
        </Stack>
      ) : null}
      {phase === "error" ? (
        <Stack gap="sm">
          <Text aria-live="polite" role="status">
            {welcomeError(t, view?.errorCode ?? null, host)}
          </Text>
          {view?.errorCode === "app_too_old" ? (
            <Button onClick={() => onUpdate()}>{t("Welcome.UpdateBridge")}</Button>
          ) : (
            <Button onClick={() => onTryAgain()}>{t("Welcome.TryAgain")}</Button>
          )}
        </Stack>
      ) : null}
    </Stack>
  );
}

function IdleBody({
  host,
  custom,
  preferDefault,
  address,
  onAddress,
  onCustom,
  onPreferDefault,
  onSignIn,
}: {
  host: string;
  custom: boolean;
  preferDefault: boolean;
  address: string;
  onAddress: (value: string) => void;
  onCustom: (value: boolean) => void;
  onPreferDefault: (value: boolean) => void;
  onSignIn: (address: string | null) => void;
}) {
  const t = useBridgeTranslations();

  if (custom) {
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSignIn(address.trim());
        }}
      >
        <Stack gap="sm">
          <TextInput
            description={t("Welcome.ServerHelp")}
            label={t("Welcome.ServerLabel")}
            onChange={(event) => onAddress(event.currentTarget.value)}
            placeholder={t("Welcome.ServerPlaceholder")}
            spellCheck={false}
            value={address}
          />
          <Button type="submit">{t("Welcome.Continue")}</Button>
          <Button
            onClick={() => {
              onCustom(false);
              onPreferDefault(true);
              onAddress("");
            }}
            type="button"
            variant="subtle"
          >
            {t("Welcome.UseDefault")}
          </Button>
        </Stack>
      </form>
    );
  }

  return (
    <Stack gap="sm">
      <Text>{t("Welcome.Body")}</Text>
      {host.length > 0 ? <Text>{t("Welcome.ServerLine", { host })}</Text> : null}
      <Button onClick={() => onSignIn(preferDefault ? DEFAULT_SERVER : null)}>
        {t("Welcome.SignIn")}
      </Button>
      <Button onClick={() => onCustom(true)} variant="subtle">
        {t("Welcome.UseDifferentServer")}
      </Button>
    </Stack>
  );
}

export { WelcomePanel };
