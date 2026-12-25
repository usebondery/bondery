import { SettingsRow } from "@bondery/mantine-next/SettingsRow";
import { SettingsSection } from "@bondery/mantine-next/SettingsSection";
import { IconFileExport, IconInfoCircle, IconLifebuoy } from "@tabler/icons-react";
import { useId, useState } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { exportDiagnostics } from "../../lib/ipc";
import { ButtonRow, cardRows } from "./rows";

function SupportCard({ version }: { version: string }) {
  const t = useBridgeTranslations();
  const sectionId = useId();
  const [exported, setExported] = useState<"done" | "failed" | null>(null);
  const exportNote = {
    done: t("Settings.Advanced.ExportDone"),
    failed: t("Settings.Advanced.ExportFailed"),
    none: t("Settings.Advanced.ExportHelp"),
  }[exported ?? "none"];

  return (
    <SettingsSection
      icon={<IconLifebuoy size={20} />}
      id={sectionId}
      title={t("Settings.Advanced.SupportTitle")}
    >
      {cardRows([
        <SettingsRow
          description={t("Settings.General.UpdatesUnavailable")}
          icon={<IconInfoCircle size={18} />}
          key="version"
          title={t("Settings.Version", { version })}
        />,
        <ButtonRow
          buttonProps={{ variant: "light" }}
          description={<span aria-live="polite">{exportNote}</span>}
          icon={<IconFileExport size={18} />}
          key="export"
          label={t("Settings.Advanced.ExportAction")}
          onClick={() => {
            setExported(null);
            return exportDiagnostics().then(
              () => setExported("done"),
              () => setExported("failed"),
            );
          }}
          title={t("Settings.Advanced.Export")}
        />,
      ])}
    </SettingsSection>
  );
}

export { SupportCard };
