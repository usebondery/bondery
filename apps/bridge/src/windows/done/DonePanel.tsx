import { Button, Checkbox, Stack, Text, Title } from "@mantine/core";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { useFocusOnOpen } from "../useFocusOnOpen";

export interface DonePanelProps {
  attention: boolean;
  name: string;
  onAttention: (enabled: boolean) => void;
  onDone: () => void;
  onImport: () => void;
  onStartAtLogin: (enabled: boolean) => void;
  platform: string;
  startAtLogin: boolean;
}

export function DonePanel({
  name,
  platform,
  startAtLogin,
  attention,
  onStartAtLogin,
  onAttention,
  onImport,
  onDone,
}: DonePanelProps) {
  const t = useBridgeTranslations();
  const headingRef = useFocusOnOpen<HTMLHeadingElement>("done");
  const hint = platform === "windows" ? t("Done.WindowsHint") : t("Done.MacHint");

  return (
    <Stack gap="md" p="lg">
      <Title order={1} ref={headingRef} tabIndex={-1}>
        {t("Done.Title")}
      </Title>
      <Text>{t("Done.Body", { name })}</Text>
      <Checkbox
        checked={startAtLogin}
        label={t("Done.StartAtLogin")}
        onChange={(event) => onStartAtLogin(event.currentTarget.checked)}
      />
      <Checkbox
        checked={attention}
        label={t("Done.Attention")}
        onChange={(event) => onAttention(event.currentTarget.checked)}
      />
      <Text fw={600}>{t("Done.ImportTitle")}</Text>
      <Text>{t("Done.ImportBody")}</Text>
      <Button onClick={() => onImport()} variant="subtle">
        {t("Done.ImportLink")}
      </Button>
      <Text>{hint}</Text>
      <Button onClick={() => onDone()}>{t("Done.Done")}</Button>
    </Stack>
  );
}
