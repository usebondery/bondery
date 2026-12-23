import type { TranslateFn } from "@bondery/translations";
import { Avatar, Button, Stack, Switch, Tabs, Text, TextInput, Title } from "@mantine/core";
import { useEffect, useState } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import type { WindowSnapshot } from "../../lib/ipc";
import { useFocusOnOpen } from "../useFocusOnOpen";
import { ConfirmDialog } from "./ConfirmDialog";

type SettingsTab = "general" | "sync" | "account" | "advanced";
type ConfirmKind = "signOut" | "server" | "disconnect" | "remove" | "uninstall";

const TABS: SettingsTab[] = ["general", "sync", "account", "advanced"];

interface SettingsPanelProps {
  exportMessage: string | null;
  onAttention: (enabled: boolean) => void;
  onChangeServer: (address: string) => void;
  onDisconnect: () => void;
  onExport: () => void;
  onOpenBondery: () => void;
  onOpenNotificationSettings: () => void;
  onPause: (paused: boolean) => void;
  onPeopleAdded: (enabled: boolean) => void;
  onRemoveAllData: () => void;
  onSignOut: () => void;
  onStartAtLogin: (enabled: boolean) => void;
  onSyncNow: () => void;
  onUninstall: () => void;
  onUpdatesAuto: (enabled: boolean) => void;
  snapshot: WindowSnapshot;
}

function SettingsPanel(props: SettingsPanelProps) {
  const t = useBridgeTranslations();
  const headingRef = useFocusOnOpen<HTMLHeadingElement>("settings");
  const [tab, setTab] = useState<SettingsTab>(tabFromHash);
  const [confirm, setConfirm] = useState<ConfirmKind | null>(null);
  const [server, setServer] = useState("");

  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  function selectTab(value: string | null) {
    const next = isTab(value) ? value : "general";
    setTab(next);
    window.location.hash = next;
  }

  const host = props.snapshot.serverHost;

  return (
    <Stack gap="md" p="lg">
      <Title order={1} ref={headingRef} tabIndex={-1}>
        {t("Settings.Title")}
      </Title>
      <Tabs keepMounted={false} onChange={selectTab} value={tab}>
        <Tabs.List>
          <Tabs.Tab value="general">{t("Settings.Tabs.General")}</Tabs.Tab>
          <Tabs.Tab value="sync">{t("Settings.Tabs.Sync")}</Tabs.Tab>
          <Tabs.Tab value="account">{t("Settings.Tabs.Account")}</Tabs.Tab>
          <Tabs.Tab value="advanced">{t("Settings.Tabs.Advanced")}</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel pt="md" value="general">
          <GeneralTab {...props} />
        </Tabs.Panel>
        <Tabs.Panel pt="md" value="sync">
          <SyncTab onAskDisconnect={() => setConfirm("disconnect")} {...props} />
        </Tabs.Panel>
        <Tabs.Panel pt="md" value="account">
          <AccountTab
            onAskServer={() => setConfirm("server")}
            onAskSignOut={() => setConfirm("signOut")}
            onServer={setServer}
            server={server}
            {...props}
          />
        </Tabs.Panel>
        <Tabs.Panel pt="md" value="advanced">
          <AdvancedTab
            onAskRemove={() => setConfirm("remove")}
            onAskUninstall={() => setConfirm("uninstall")}
            {...props}
          />
        </Tabs.Panel>
      </Tabs>
      {confirm === null ? null : (
        <ConfirmDialog
          action={confirmAction(t, confirm)}
          body={confirmBody(t, confirm, host)}
          cancel={t("Settings.Confirm.Cancel")}
          onClose={() => setConfirm(null)}
          onConfirm={() => {
            const kind = confirm;
            setConfirm(null);
            if (kind === "signOut") {
              props.onSignOut();
            }
            if (kind === "disconnect") {
              props.onDisconnect();
            }
            if (kind === "server") {
              props.onChangeServer(server.trim());
            }
            if (kind === "remove") {
              props.onRemoveAllData();
            }
            if (kind === "uninstall") {
              props.onUninstall();
            }
          }}
          opened
          title={confirmTitle(t, confirm, host)}
        />
      )}
    </Stack>
  );
}

function GeneralTab({
  snapshot,
  onStartAtLogin,
  onAttention,
  onPeopleAdded,
  onUpdatesAuto,
  onOpenNotificationSettings,
}: SettingsPanelProps) {
  const t = useBridgeTranslations();
  return (
    <Stack gap="sm">
      <Text>{t("Settings.Version", { version: snapshot.version })}</Text>
      <Text>{t("Settings.General.SyncPace")}</Text>
      <Text>{t("Settings.General.UpdatesUnavailable")}</Text>
      {snapshot.needsMove ? (
        <Stack gap="xs">
          <Text>{t("Settings.General.NeedsMove")}</Text>
          <Text>{t("Settings.General.NeedsMoveHelp")}</Text>
        </Stack>
      ) : null}
      <Switch
        checked={snapshot.startAtLogin}
        label={t("Settings.General.StartAtLogin")}
        onChange={(event) => onStartAtLogin(event.currentTarget.checked)}
      />
      <Switch
        checked={snapshot.attention}
        label={t("Settings.General.Attention")}
        onChange={(event) => onAttention(event.currentTarget.checked)}
      />
      <Text size="sm">
        {t("Settings.General.NotificationsHelp")}{" "}
        <Button onClick={() => onOpenNotificationSettings()} variant="subtle">
          {t("Settings.General.OpenNotificationSettings")}
        </Button>
      </Text>
      <Switch
        checked={snapshot.peopleAdded}
        label={t("Settings.General.PeopleAdded")}
        onChange={(event) => onPeopleAdded(event.currentTarget.checked)}
      />
      <Switch
        checked={snapshot.updatesAuto}
        label={t("Settings.General.UpdatesAuto")}
        onChange={(event) => onUpdatesAuto(event.currentTarget.checked)}
      />
    </Stack>
  );
}

function SyncTab({
  snapshot,
  onSyncNow,
  onPause,
  onAskDisconnect,
}: SettingsPanelProps & { onAskDisconnect: () => void }) {
  const t = useBridgeTranslations();
  const syncLabel =
    snapshot.showSyncNow || snapshot.nextSync === null
      ? t("Settings.Sync.SyncNow")
      : t("Settings.Sync.NextSync", { time: snapshot.nextSync });

  return (
    <Stack gap="sm">
      <Text fw={600}>{t("Settings.Sync.LinkedIn")}</Text>
      <Text aria-live="polite">{snapshot.statusLine}</Text>
      {snapshot.linkedinConnected ? (
        <Text>{snapshot.linkedinName}</Text>
      ) : (
        <Text>{t("Settings.Sync.NotConnected")}</Text>
      )}
      {snapshot.linkedinConnected && !snapshot.signedIn ? (
        <Text>{t("Settings.Sync.WaitingForSignIn")}</Text>
      ) : null}
      <Button disabled={!snapshot.showSyncNow} onClick={() => onSyncNow()}>
        {syncLabel}
      </Button>
      {snapshot.signedIn ? (
        <Button onClick={() => onPause(!snapshot.paused)} variant="default">
          {snapshot.paused ? t("Settings.Sync.Resume") : t("Settings.Sync.Pause")}
        </Button>
      ) : null}
      {snapshot.linkedinConnected ? (
        <Button color="red" onClick={() => onAskDisconnect()} variant="subtle">
          {t("Settings.Sync.Disconnect")}
        </Button>
      ) : null}
    </Stack>
  );
}

function AccountTab({
  snapshot,
  server,
  onServer,
  onOpenBondery,
  onAskSignOut,
  onAskServer,
}: SettingsPanelProps & {
  server: string;
  onServer: (value: string) => void;
  onAskSignOut: () => void;
  onAskServer: () => void;
}) {
  const t = useBridgeTranslations();

  if (!snapshot.signedIn) {
    return <Text>{t("Settings.Account.SignedOut")}</Text>;
  }

  return (
    <Stack gap="sm">
      <Avatar name={snapshot.displayName} src={snapshot.picture} />
      <Text>{snapshot.displayName}</Text>
      <Text>{snapshot.email}</Text>
      {snapshot.defaultServer ? null : <Text>{snapshot.serverHost}</Text>}
      <Button onClick={() => onOpenBondery()}>{t("Settings.Account.Open")}</Button>
      <Button color="red" onClick={() => onAskSignOut()} variant="default">
        {t("Settings.Account.SignOut")}
      </Button>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onAskServer();
        }}
      >
        <Stack gap="sm">
          <TextInput
            label={t("Settings.Account.ServerLabel")}
            onChange={(event) => onServer(event.currentTarget.value)}
            spellCheck={false}
            value={server}
          />
          <Button disabled={server.trim().length === 0} type="submit" variant="default">
            {t("Settings.Account.DifferentServer")}
          </Button>
        </Stack>
      </form>
    </Stack>
  );
}

function AdvancedTab({
  snapshot,
  exportMessage,
  onExport,
  onAskRemove,
  onAskUninstall,
}: SettingsPanelProps & { onAskRemove: () => void; onAskUninstall: () => void }) {
  const t = useBridgeTranslations();
  return (
    <Stack gap="sm">
      <Text>{t("Settings.Advanced.ExportHelp")}</Text>
      <Button onClick={() => onExport()}>{t("Settings.Advanced.Export")}</Button>
      {exportMessage === null ? null : <Text aria-live="polite">{exportMessage}</Text>}
      <Button color="red" onClick={() => onAskRemove()} variant="default">
        {t("Settings.Advanced.Remove")}
      </Button>
      {snapshot.platform === "macos" ? (
        <Button color="red" onClick={() => onAskUninstall()} variant="subtle">
          {t("Settings.Advanced.Uninstall")}
        </Button>
      ) : null}
      <Text size="sm">{t("Settings.Version", { version: snapshot.version })}</Text>
    </Stack>
  );
}

function tabFromHash(): SettingsTab {
  const hash = window.location.hash.startsWith("#")
    ? window.location.hash.slice(1)
    : window.location.hash;
  return isTab(hash) ? hash : "general";
}

function isTab(value: string | null): value is SettingsTab {
  return value !== null && TABS.includes(value as SettingsTab);
}

function confirmTitle(t: TranslateFn<"Bridge">, kind: ConfirmKind | null, host: string): string {
  if (kind === "server") {
    return t("Settings.Confirm.ServerTitle", { host });
  }
  if (kind === "disconnect") {
    return t("Settings.Confirm.DisconnectTitle");
  }
  if (kind === "remove") {
    return t("Settings.Confirm.RemoveTitle");
  }
  if (kind === "uninstall") {
    return t("Settings.Confirm.UninstallTitle");
  }
  return t("Settings.Confirm.SignOutTitle");
}

function confirmBody(t: TranslateFn<"Bridge">, kind: ConfirmKind | null, host: string): string {
  if (kind === "server") {
    return t("Settings.Confirm.ServerBody", { host });
  }
  if (kind === "disconnect") {
    return t("Settings.Confirm.DisconnectBody");
  }
  if (kind === "remove") {
    return t("Settings.Confirm.RemoveBody");
  }
  if (kind === "uninstall") {
    return t("Settings.Confirm.UninstallBody");
  }
  return t("Settings.Confirm.SignOutBody");
}

function confirmAction(t: TranslateFn<"Bridge">, kind: ConfirmKind | null): string {
  if (kind === "server") {
    return t("Settings.Confirm.ServerAction");
  }
  if (kind === "disconnect") {
    return t("Settings.Confirm.DisconnectAction");
  }
  if (kind === "remove") {
    return t("Settings.Confirm.RemoveAction");
  }
  if (kind === "uninstall") {
    return t("Settings.Confirm.UninstallAction");
  }
  return t("Settings.Confirm.SignOutAction");
}

export { SettingsPanel };
