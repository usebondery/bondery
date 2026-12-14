import { detachPromise } from "@bondery/helpers/async";
import { Stack, Text, Title } from "@mantine/core";
import { useEffect, useState } from "react";
import { useBridgeTranslations } from "../lib/i18n/generated/hooks";
import { getAppInfo } from "../lib/ipc";

export function SettingsWindow() {
  const t = useBridgeTranslations();
  const [version, setVersion] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    detachPromise(
      getAppInfo().then(
        (info) => {
          if (active) {
            setVersion(info.version);
          }
        },
        () => {
          if (active) {
            setUnavailable(true);
          }
        },
      ),
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <Stack gap="xs" p="md">
      <Title order={1}>{t("Settings.Title")}</Title>
      {version !== null ? <Text>{t("Settings.Version", { version })}</Text> : null}
      {unavailable ? <Text>{t("Settings.VersionUnavailable")}</Text> : null}
    </Stack>
  );
}
