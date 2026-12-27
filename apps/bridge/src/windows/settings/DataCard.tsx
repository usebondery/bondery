import { SettingsSection } from "@bondery/mantine-next/SettingsSection";
import { IconDatabase, IconTrash } from "@tabler/icons-react";
import { useId, useState } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { removeAllData, uninstallBridge } from "../../lib/ipc";
import { ConfirmDialog } from "./ConfirmDialog";
import { ButtonRow, cardRows } from "./rows";

function DataCard({ platform }: { platform: string }) {
  const t = useBridgeTranslations();
  const sectionId = useId();
  const [dialog, setDialog] = useState<"remove" | "uninstall" | null>(null);
  const close = () => setDialog(null);

  return (
    <>
      <SettingsSection
        icon={<IconDatabase size={20} />}
        id={sectionId}
        title={t("Settings.Advanced.DataTitle")}
      >
        {cardRows([
          <ButtonRow
            buttonProps={{ color: "red", variant: "light" }}
            danger
            description={t("Settings.Advanced.RemoveHelp")}
            icon={<IconTrash size={18} />}
            key="remove"
            label={t("Settings.Confirm.RemoveAction")}
            onClick={() => {
              setDialog("remove");
            }}
            title={t("Settings.Advanced.Remove")}
          />,
          platform === "macos" ? (
            <ButtonRow
              buttonProps={{ color: "red", variant: "light" }}
              danger
              description={t("Settings.Advanced.UninstallHelp")}
              icon={<IconTrash size={18} />}
              key="uninstall"
              label={t("Settings.Confirm.UninstallAction")}
              onClick={() => {
                setDialog("uninstall");
              }}
              title={t("Settings.Advanced.Uninstall")}
            />
          ) : null,
        ])}
      </SettingsSection>
      {dialog === "remove" ? (
        <ConfirmDialog
          action={t("Settings.Confirm.RemoveAction")}
          body={t("Settings.Confirm.RemoveBody")}
          icon={<IconTrash size={16} />}
          onClose={close}
          onConfirm={removeAllData}
          title={t("Settings.Confirm.RemoveTitle")}
        />
      ) : null}
      {dialog === "uninstall" ? (
        <ConfirmDialog
          action={t("Settings.Confirm.UninstallAction")}
          body={t("Settings.Confirm.UninstallBody")}
          icon={<IconTrash size={16} />}
          onClose={close}
          onConfirm={uninstallBridge}
          title={t("Settings.Confirm.UninstallTitle")}
        />
      ) : null}
    </>
  );
}

export { DataCard };
