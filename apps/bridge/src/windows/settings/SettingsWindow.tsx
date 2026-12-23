import { detachPromise } from "@bondery/helpers/async";
import { useCallback, useEffect, useState } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import {
  changeServer,
  disconnectLinkedIn,
  exportDiagnostics,
  openBondery,
  openNotificationSettings,
  removeAllData,
  setAttention,
  setPaused,
  setPeopleAdded,
  setStartAtLogin,
  setUpdatesAuto,
  signOut,
  syncNow,
  uninstallBridge,
  type WindowSnapshot,
  windowSnapshot,
} from "../../lib/ipc";
import { WindowHeading } from "../WindowHeading";
import { SettingsPanel } from "./SettingsPanel";

export function SettingsWindow() {
  const t = useBridgeTranslations();
  const [snapshot, setSnapshot] = useState<WindowSnapshot | null>(null);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const reload = useCallback(() => {
    detachPromise(windowSnapshot().then(setSnapshot, () => undefined));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  if (snapshot === null) {
    return <WindowHeading title={t("Settings.Title")} />;
  }

  return (
    <SettingsPanel
      exportMessage={exportMessage}
      onAttention={(enabled) => {
        detachPromise(setAttention(enabled).then(reload));
      }}
      onChangeServer={(address) => {
        detachPromise(changeServer(address).then(reload, reload));
      }}
      onDisconnect={() => {
        detachPromise(disconnectLinkedIn().then(reload));
      }}
      onExport={() => {
        detachPromise(
          exportDiagnostics().then(
            () => setExportMessage(t("Settings.Advanced.ExportDone")),
            () => setExportMessage(t("Settings.Advanced.ExportFailed")),
          ),
        );
      }}
      onOpenBondery={() => {
        detachPromise(openBondery());
      }}
      onOpenNotificationSettings={() => {
        detachPromise(openNotificationSettings());
      }}
      onPause={(paused) => {
        detachPromise(setPaused(paused).then(reload));
      }}
      onPeopleAdded={(enabled) => {
        detachPromise(setPeopleAdded(enabled).then(reload));
      }}
      onRemoveAllData={() => {
        detachPromise(removeAllData());
      }}
      onSignOut={() => {
        detachPromise(signOut().then(reload));
      }}
      onStartAtLogin={(enabled) => {
        detachPromise(setStartAtLogin(enabled).then(reload));
      }}
      onSyncNow={() => {
        detachPromise(syncNow().then(reload, reload));
      }}
      onUninstall={() => {
        detachPromise(uninstallBridge());
      }}
      onUpdatesAuto={(enabled) => {
        detachPromise(setUpdatesAuto(enabled).then(reload));
      }}
      snapshot={snapshot}
    />
  );
}
