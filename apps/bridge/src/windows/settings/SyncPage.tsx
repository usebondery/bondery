import { BrandIcon } from "@bondery/branding/react/BrandIcon";
import { PhotoAvatar } from "@bondery/mantine-next/PhotoAvatar";
import { SettingsRow } from "@bondery/mantine-next/SettingsRow";
import { SettingsSection } from "@bondery/mantine-next/SettingsSection";
import { Image, Stack } from "@mantine/core";
import { IconClock, IconPlayerPause, IconPlugConnectedX, IconRefresh } from "@tabler/icons-react";
import { useEffect, useId, useState } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import {
  disconnectLinkedIn,
  runTrayAction,
  setPaused,
  syncNow,
  type WindowSnapshot,
} from "../../lib/ipc";
import { showSuccessToast } from "../../lib/resultToast";
import { BADGES } from "../main/badges";
import { ConfirmDialog } from "./ConfirmDialog";
import { ButtonRow, cardRows, SwitchRow } from "./rows";

/** States in which nothing is wrong: only the schedule decides when the next run starts. */
const SCHEDULED = new Set(["ok", "stale", "watching"]);

/** Why "Sync now" is off. The status line already says it, except when only the schedule does. */
function syncOffReason(snapshot: WindowSnapshot, scheduled: string): string | null {
  if (snapshot.showSyncNow) {
    return null;
  }
  return SCHEDULED.has(snapshot.status) ? scheduled : snapshot.statusLine;
}

interface PageProps {
  reload: () => Promise<void>;
  snapshot: WindowSnapshot;
}

function SyncPage({ notice, reload, snapshot }: PageProps & { notice: boolean }) {
  const t = useBridgeTranslations();
  const sectionId = useId();
  const [confirm, setConfirm] = useState(false);
  const connected = t("Settings.Sync.ConnectedNotice");

  useEffect(() => {
    if (notice) {
      showSuccessToast({ id: "bridge-linkedin-connected", message: connected });
    }
  }, [notice, connected]);

  return (
    <Stack gap="md">
      <SettingsSection
        icon={<BrandIcon name="linkedin" size={20} />}
        id={`${sectionId}-linkedin`}
        title={t("Settings.Sync.LinkedIn")}
      >
        {cardRows([
          <StatusRow key="status" reload={reload} snapshot={snapshot} />,
          <ButtonRow
            buttonProps={{
              disabledReason: syncOffReason(snapshot, t("Settings.Sync.StartsOnItsOwn")),
              leftSection: <IconRefresh size={14} />,
              loading: snapshot.status === "syncing",
              variant: "light",
            }}
            description={
              <>
                {t("Settings.General.SyncPace")}
                {snapshot.nextSync === null ? null : (
                  <>
                    <br />
                    {t("Tray.NextSync", { time: snapshot.nextSync })}
                  </>
                )}
              </>
            }
            icon={<IconClock size={18} />}
            key="daily"
            label={t("Settings.Sync.SyncNow")}
            onClick={syncNow}
            reload={reload}
            title={t("Settings.Sync.DailyTitle")}
          />,
          <SwitchRow
            checked={snapshot.paused}
            description={t("Settings.Sync.PauseHelp")}
            icon={<IconPlayerPause size={18} />}
            key="pause"
            onChange={setPaused}
            reload={reload}
            title={t("Settings.Sync.Pause")}
          />,
          snapshot.linkedinConnected ? (
            <AccountRow key="account" onDisconnect={() => setConfirm(true)} snapshot={snapshot} />
          ) : null,
        ])}
      </SettingsSection>
      {confirm ? (
        <ConfirmDialog
          action={t("Settings.Confirm.DisconnectAction")}
          body={t("Settings.Confirm.DisconnectBody")}
          icon={<IconPlugConnectedX size={16} />}
          onClose={() => setConfirm(false)}
          onConfirm={async () => {
            await disconnectLinkedIn();
            await reload();
          }}
          title={t("Settings.Confirm.DisconnectTitle")}
        />
      ) : null}
    </Stack>
  );
}

function AccountRow({
  onDisconnect,
  snapshot,
}: {
  onDisconnect: () => void;
  snapshot: WindowSnapshot;
}) {
  const t = useBridgeTranslations();
  const name = snapshot.linkedinName || t("Settings.Sync.LinkedIn");

  return (
    <ButtonRow
      buttonProps={{
        color: "red",
        leftSection: <IconPlugConnectedX size={14} />,
        variant: "light",
      }}
      description={t("Settings.Sync.AccountHelp")}
      label={t("Settings.Sync.Disconnect")}
      leading={
        <PhotoAvatar name={name} radius="xl" size={32} src={snapshot.linkedinPhoto ?? undefined} />
      }
      onClick={() => {
        onDisconnect();
      }}
      title={name}
    />
  );
}

/** The status in words, with the same image and action as the tray. */
function StatusRow({ reload, snapshot }: PageProps) {
  const { badge, badgeLabel, primaryAction, statusLine } = snapshot;
  const image = <Image alt="" h={32} src={BADGES[badge].image} w={32} />;
  const description = statusLine === badgeLabel ? undefined : statusLine;

  return (
    <div aria-live="polite">
      {primaryAction ? (
        <ButtonRow
          description={description}
          label={primaryAction.label}
          leading={image}
          onClick={() => runTrayAction(primaryAction.id)}
          reload={reload}
          title={badgeLabel}
        />
      ) : (
        <SettingsRow description={description} leading={image} title={badgeLabel} />
      )}
    </div>
  );
}

export type { PageProps };
export { SyncPage };
