import { detachPromise } from "@bondery/helpers/async";
import { ActionButton } from "@bondery/mantine-next/ActionButton";
import { Alert } from "@mantine/core";
import { IconAlertTriangle, IconRefresh, IconSettings, IconUsers } from "@tabler/icons-react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import type { MainView } from "../../lib/ipc";
import { useBridgeSnapshot } from "../../lib/useBridgeSnapshot";
import { Sidebar } from "../main/Sidebar";
import { PeoplePage } from "../people/PeoplePage";
import { LoadingCards } from "./LoadingCards";
import { PageFrame } from "./PageFrame";
import { SettingsPage } from "./SettingsPage";
import { type PageProps, SyncPage } from "./SyncPage";

type AppPage = "sync" | "people" | "general";

const ICONS = {
  general: IconSettings,
  people: IconUsers,
  sync: IconRefresh,
};

interface SettingsViewProps {
  /** Say on the Sync page that LinkedIn is connected. */
  notice: boolean;
  onNavigate: (view: MainView) => void;
  page: AppPage;
}

/** The app views: the sidebar and one page. All pages share one read of the window data. */
function SettingsView({ notice, onNavigate, page }: SettingsViewProps) {
  const t = useBridgeTranslations();
  const { failed, reload, snapshot } = useBridgeSnapshot();
  const titles = {
    general: t("Settings.Title"),
    people: t("People.Title"),
    sync: t("Settings.Tabs.Sync"),
  };

  let content = <LoadingCards />;
  if (failed) {
    content = (
      <Alert color="red" icon={<IconAlertTriangle size={18} />} title={t("Settings.LoadFailed")}>
        <ActionButton color="red" onClick={() => detachPromise(reload())} size="xs" variant="light">
          {t("Welcome.TryAgain")}
        </ActionButton>
      </Alert>
    );
  } else if (snapshot !== null) {
    content = (
      <Page
        notice={notice}
        onNavigate={onNavigate}
        page={page}
        reload={reload}
        snapshot={snapshot}
      />
    );
  }

  return (
    <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
      <Sidebar onNavigate={onNavigate} snapshot={snapshot} view={page} />
      {/* The key moves focus to the heading of each new page. */}
      <PageFrame icon={ICONS[page]} key={page} pageId={page} title={titles[page]}>
        {content}
      </PageFrame>
    </div>
  );
}

function Page({ notice, onNavigate, page, ...props }: PageProps & SettingsViewProps) {
  if (page === "general") {
    return <SettingsPage onNavigate={onNavigate} {...props} />;
  }
  if (page === "people") {
    return <PeoplePage onNavigate={onNavigate} />;
  }
  return <SyncPage notice={notice} {...props} />;
}

export type { AppPage, SettingsViewProps };
export { SettingsView };
