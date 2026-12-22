import { Button, List, Stack, Text, Title } from "@mantine/core";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { useFocusOnOpen } from "../useFocusOnOpen";

type ConnectPhase =
  | "disclosure"
  | "waiting"
  | "closed"
  | "wrong_account"
  | "connected"
  | "elsewhere";

interface ConnectPanelProps {
  computer?: string;
  host: string;
  name: string;
  newName?: string;
  oldName?: string;
  onCancel: () => void;
  onConnectHere: () => void;
  onContinue: () => void;
  onNotNow: () => void;
  onSetPassword: () => void;
  onShowWindow: () => void;
  onStay: () => void;
  onSwitch: () => void;
  onTryAgain: () => void;
  phase: ConnectPhase;
  statusLine: string;
}

function ConnectPanel({
  phase,
  name,
  host,
  statusLine,
  oldName = "",
  newName = "",
  computer = "",
  onContinue,
  onNotNow,
  onShowWindow,
  onCancel,
  onTryAgain,
  onSetPassword,
  onSwitch,
  onStay,
  onConnectHere,
}: ConnectPanelProps) {
  const t = useBridgeTranslations();
  const headingRef = useFocusOnOpen<HTMLHeadingElement>(phase);

  return (
    <Stack gap="md" p="lg">
      <Text size="sm">{t("Connect.Header", { host, name })}</Text>
      <Title order={1} ref={headingRef} tabIndex={-1}>
        {phase === "wrong_account" ? t("Connect.WrongTitle") : t("Connect.Title")}
      </Title>
      {phase === "disclosure" ? (
        <Disclosure onContinue={onContinue} onNotNow={onNotNow} onSetPassword={onSetPassword} />
      ) : null}
      {phase === "waiting" ? (
        <Stack gap="sm">
          <Text aria-live="polite">{t("Connect.Waiting")}</Text>
          <Button onClick={() => onShowWindow()}>{t("Connect.ShowWindow")}</Button>
          <Button onClick={() => onCancel()} variant="default">
            {t("Connect.Cancel")}
          </Button>
        </Stack>
      ) : null}
      {phase === "closed" ? (
        <Stack gap="sm">
          <Text>{t("Connect.Closed")}</Text>
          <Button onClick={() => onTryAgain()}>{t("Connect.TryAgain")}</Button>
        </Stack>
      ) : null}
      {phase === "wrong_account" ? (
        <Stack gap="sm">
          <Text>{t("Connect.WrongBody", { newName, oldName })}</Text>
          <Text>{t("Connect.WrongHelp", { newName })}</Text>
          <Button onClick={() => onSwitch()}>{t("Connect.WrongSwitch", { newName })}</Button>
          <Button onClick={() => onStay()} variant="default">
            {t("Connect.WrongStay", { oldName })}
          </Button>
        </Stack>
      ) : null}
      {phase === "elsewhere" ? (
        <Stack gap="sm">
          <Text>{t("Connect.ElsewhereBody", { computer })}</Text>
          <Button onClick={() => onNotNow()}>{t("Connect.NotNow")}</Button>
          <Button onClick={() => onConnectHere()} variant="default">
            {t("Connect.ElsewhereHere")}
          </Button>
        </Stack>
      ) : null}
      {phase === "connected" ? (
        <Stack gap="sm">
          <Text>{statusLine}</Text>
          <Button onClick={() => onNotNow()} variant="default">
            {t("Done.Done")}
          </Button>
        </Stack>
      ) : null}
    </Stack>
  );
}

function Disclosure({
  onContinue,
  onNotNow,
  onSetPassword,
}: {
  onContinue: () => void;
  onNotNow: () => void;
  onSetPassword: () => void;
}) {
  const t = useBridgeTranslations();
  // pending legal review
  const risk = t("Connect.Risk");

  return (
    <Stack gap="sm">
      <Text>{t("Connect.Lead")}</Text>
      <Text fw={600}>{t("Connect.ReadsTitle")}</Text>
      <List>
        <List.Item>{t("Connect.ReadsList")}</List.Item>
        <List.Item>{t("Connect.ReadsProfile")}</List.Item>
      </List>
      <Text fw={600}>{t("Connect.NeverTitle")}</Text>
      <List>
        <List.Item>{t("Connect.NeverMessages")}</List.Item>
        <List.Item>{t("Connect.NeverPost")}</List.Item>
        <List.Item>{t("Connect.NeverPassword")}</List.Item>
      </List>
      <Text fw={600}>{t("Connect.PaceTitle")}</Text>
      <Text>{t("Connect.PaceBody")}</Text>
      <Text>{risk}</Text>
      <Text>{t("Connect.Expect")}</Text>
      <Text>{t("Connect.SignInNote")}</Text>
      <Button onClick={() => onSetPassword()} variant="subtle">
        {t("Connect.SetPassword")}
      </Button>
      <Button onClick={() => onContinue()}>{t("Connect.Continue")}</Button>
      <Button onClick={() => onNotNow()} variant="default">
        {t("Connect.NotNow")}
      </Button>
    </Stack>
  );
}

export type { ConnectPanelProps, ConnectPhase };
export { ConnectPanel };
