import { detachPromise } from "@bondery/helpers/async";
import { PhotoAvatar } from "@bondery/mantine-next/PhotoAvatar";
import { SettingsSection } from "@bondery/mantine-next/SettingsSection";
import { IconExternalLink, IconLogout, IconServer2, IconUserCircle } from "@tabler/icons-react";
import { useId, useState } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { changeServer, type MainView, openAccountSettings, signOut } from "../../lib/ipc";
import { ConfirmDialog } from "./ConfirmDialog";
import { ButtonRow, cardRows } from "./rows";
import { ServerDialog } from "./ServerDialog";
import type { PageProps } from "./SyncPage";

/** Who is signed in, on which server. The first card of Settings. */
function AccountCard({
  onNavigate,
  reload,
  snapshot,
}: PageProps & { onNavigate: (view: MainView) => void }) {
  const t = useBridgeTranslations();
  const sectionId = useId();
  const [dialog, setDialog] = useState<"server" | "signOut" | null>(null);
  const close = () => setDialog(null);

  return (
    <SettingsSection
      icon={<IconUserCircle size={20} />}
      id={`${sectionId}-account`}
      title={t("Settings.Tabs.Account")}
    >
      {cardRows([
        <ButtonRow
          buttonProps={{ rightSection: <IconExternalLink size={14} />, variant: "default" }}
          description={snapshot.email}
          key="user"
          label={t("Settings.Account.AccountSettings")}
          leading={
            <PhotoAvatar
              name={snapshot.displayName}
              radius="xl"
              size={32}
              src={snapshot.userPhoto ?? undefined}
            />
          }
          onClick={openAccountSettings}
          title={snapshot.displayName}
        />,
        <ButtonRow
          buttonProps={{ variant: "default" }}
          description={snapshot.serverHost}
          icon={<IconServer2 size={18} />}
          key="server"
          label={t("Settings.Account.DifferentServer")}
          onClick={() => {
            setDialog("server");
          }}
          title={t("Settings.Account.ServerLabel")}
        />,
        <ButtonRow
          buttonProps={{ color: "red", variant: "light" }}
          description={t("Settings.Confirm.SignOutBody")}
          icon={<IconLogout size={18} />}
          key="signOut"
          label={t("Settings.Account.SignOut")}
          onClick={() => {
            setDialog("signOut");
          }}
          title={t("Settings.Account.SignOut")}
        />,
      ])}
      <AccountDialogs
        dialog={dialog}
        host={snapshot.serverHost}
        onClose={close}
        onNavigate={onNavigate}
        reload={reload}
      />
    </SettingsSection>
  );
}

function AccountDialogs({
  dialog,
  host,
  onClose,
  onNavigate,
  reload,
}: {
  dialog: "server" | "signOut" | null;
  host: string;
  onClose: () => void;
  onNavigate: (view: MainView) => void;
  reload: () => Promise<void>;
}) {
  const t = useBridgeTranslations();

  if (dialog === "signOut") {
    return (
      <ConfirmDialog
        action={t("Settings.Confirm.SignOutAction")}
        body={t("Settings.Confirm.SignOutBody")}
        icon={<IconLogout size={16} />}
        onClose={onClose}
        onConfirm={async () => {
          await signOut();
          await reload();
          onNavigate("welcome");
        }}
        title={t("Settings.Confirm.SignOutTitle")}
      />
    );
  }
  if (dialog === "server") {
    return (
      <ServerDialog
        host={host}
        onClose={onClose}
        onSubmit={(address) => {
          // The Welcome view follows the sign-in phase, and it shows the errors.
          detachPromise(changeServer(address));
          onNavigate("welcome");
        }}
      />
    );
  }
  return null;
}

export { AccountCard };
