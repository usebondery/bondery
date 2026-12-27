import { detachPromise } from "@bondery/helpers/async";
import { PageScrollArea } from "@bondery/mantine-next/PageScrollArea";
import { PhotoAvatar } from "@bondery/mantine-next/PhotoAvatar";
import { SidebarNavItem } from "@bondery/mantine-next/SidebarNavItem";
import { SidebarUserCard } from "@bondery/mantine-next/SidebarUserCard";
import { Box, Stack } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import {
  IconExternalLink,
  IconRefresh,
  IconSettings,
  IconUserCircle,
  IconUsers,
} from "@tabler/icons-react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { type MainView, openBondery, type WindowSnapshot } from "../../lib/ipc";
import { BADGES } from "./badges";
import classes from "./Sidebar.module.css";

/** The same width as the media query in app.css. */
const RAIL_QUERY = "(max-width: 759.98px)";

interface SidebarProps {
  onNavigate: (view: MainView) => void;
  /** Null while the first read runs. */
  snapshot: WindowSnapshot | null;
  view: MainView;
}

function Sidebar({ onNavigate, snapshot, view }: SidebarProps) {
  const t = useBridgeTranslations();
  const collapsed = useMediaQuery(RAIL_QUERY, false, { getInitialValueInEffect: false }) === true;
  const color = snapshot === null ? null : BADGES[snapshot.badge].color;

  // The structure and the spacing of the web app's sidebar, with Open Bondery in the search row.
  return (
    <nav className={classes["nav"]}>
      <PageScrollArea styles={{ content: { padding: "var(--mantine-spacing-md)" } }}>
        <Box mb="xs">
          <SidebarNavItem
            bordered
            collapsed={collapsed}
            icon={IconExternalLink}
            label={t("Tray.OpenBondery")}
            onClick={() => detachPromise(openBondery())}
          />
        </Box>
        <Stack gap="0.5rem">
          <SidebarNavItem
            active={view === "sync"}
            collapsed={collapsed}
            icon={IconRefresh}
            indicator={
              snapshot === null || color === null ? null : { color, label: snapshot.badgeLabel }
            }
            label={t("Settings.Tabs.Sync")}
            onClick={() => onNavigate("sync")}
          />
          <SidebarNavItem
            active={view === "people"}
            collapsed={collapsed}
            icon={IconUsers}
            label={t("People.Title")}
            onClick={() => onNavigate("people")}
          />
        </Stack>
        <Stack gap="0.5rem" mb="xs" mt="auto" style={{ flexShrink: 0 }}>
          <SidebarNavItem
            active={view === "general"}
            collapsed={collapsed}
            icon={IconSettings}
            label={t("Settings.Title")}
            onClick={() => onNavigate("general")}
          />
        </Stack>
        <Box mb="xs">
          {snapshot === null ? (
            <UserCardSpace collapsed={collapsed} />
          ) : (
            <UserCard
              collapsed={collapsed}
              onClick={() => onNavigate("general")}
              snapshot={snapshot}
            />
          )}
        </Box>
      </PageScrollArea>
    </nav>
  );
}

/** Keeps the height of the card during the first read, so Settings does not move. */
function UserCardSpace({ collapsed }: { collapsed: boolean }) {
  return (
    <div style={{ visibility: "hidden" }}>
      <SidebarUserCard
        ariaLabel=""
        avatar={<IconUserCircle size={26} stroke={1.5} />}
        collapsed={collapsed}
        name="&nbsp;"
      />
    </div>
  );
}

/** Opens Settings, where the account is. Only the Settings entry shows as the current page. */
function UserCard({
  collapsed,
  onClick,
  snapshot,
}: {
  collapsed: boolean;
  onClick: () => void;
  snapshot: WindowSnapshot;
}) {
  const t = useBridgeTranslations();
  const { signedIn, displayName, userPhoto } = snapshot;
  const name = signedIn ? displayName : t("Tray.NotSignedIn");

  return (
    <SidebarUserCard
      ariaLabel={`${t("Settings.Title")}, ${name}`}
      avatar={
        signedIn ? (
          <PhotoAvatar name={displayName} radius="xl" size="sm" src={userPhoto ?? undefined} />
        ) : (
          <IconUserCircle size={26} stroke={1.5} />
        )
      }
      collapsed={collapsed}
      name={name}
      onClick={onClick}
    />
  );
}

export type { SidebarProps };
export { Sidebar };
