import { SettingsSection } from "@bondery/mantine-next/SettingsSection";
import { Alert, Text } from "@mantine/core";
import {
  IconAlertTriangle,
  IconBell,
  IconBellCog,
  IconPower,
  IconUserPlus,
} from "@tabler/icons-react";
import { useId } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import {
  type MainView,
  openNotificationSettings,
  setAttention,
  setPeopleAdded,
  setStartAtLogin,
} from "../../lib/ipc";
import { AccountCard } from "./AccountCard";
import { DataCard } from "./DataCard";
import { PreferencesCard } from "./PreferencesCard";
import { ButtonRow, cardRows, SwitchRow } from "./rows";
import { SupportCard } from "./SupportCard";
import type { PageProps } from "./SyncPage";

function SettingsPage({
  onNavigate,
  reload,
  snapshot,
}: PageProps & { onNavigate: (view: MainView) => void }) {
  const t = useBridgeTranslations();
  const sectionId = useId();

  return (
    <>
      {snapshot.needsMove ? (
        <Alert
          color="orange"
          icon={<IconAlertTriangle size={18} />}
          title={t("Settings.General.NeedsMove")}
        >
          <Text size="sm">{t("Settings.General.NeedsMoveHelp")}</Text>
        </Alert>
      ) : null}
      <AccountCard onNavigate={onNavigate} reload={reload} snapshot={snapshot} />
      <PreferencesCard />
      <SettingsSection
        icon={<IconPower size={20} />}
        id={`${sectionId}-startup`}
        title={t("Settings.General.StartupTitle")}
      >
        {cardRows([
          <SwitchRow
            checked={snapshot.startAtLogin}
            description={t("Settings.General.StartAtLoginHelp")}
            disabledReason={snapshot.needsMove ? t("Settings.General.NeedsMoveHelp") : null}
            icon={<IconPower size={18} />}
            key="start"
            onChange={setStartAtLogin}
            reload={reload}
            title={t("Settings.General.StartAtLogin")}
          />,
        ])}
      </SettingsSection>
      <SettingsSection
        icon={<IconBell size={20} />}
        id={`${sectionId}-notifications`}
        title={t("Settings.General.NotificationsTitle")}
      >
        {cardRows([
          <SwitchRow
            checked={snapshot.attention}
            description={t("Settings.General.AttentionHelp")}
            icon={<IconBell size={18} />}
            key="attention"
            onChange={setAttention}
            reload={reload}
            title={t("Settings.General.Attention")}
          />,
          <SwitchRow
            checked={snapshot.peopleAdded}
            description={t("Settings.General.PeopleAddedHelp")}
            icon={<IconUserPlus size={18} />}
            key="people"
            onChange={setPeopleAdded}
            reload={reload}
            title={t("Settings.General.PeopleAdded")}
          />,
          <ButtonRow
            buttonProps={{ variant: "default" }}
            description={t("Settings.General.NotificationsHelpBody")}
            icon={<IconBellCog size={18} />}
            key="help"
            label={t("Settings.General.OpenNotificationSettings")}
            onClick={openNotificationSettings}
            title={t("Settings.General.NotificationsHelp")}
          />,
        ])}
      </SettingsSection>
      <SupportCard version={snapshot.version} />
      <DataCard platform={snapshot.platform} />
    </>
  );
}

export { SettingsPage };
