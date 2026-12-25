import {
  IconClock,
  IconDownload,
  IconExternalLink,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlugConnected,
  IconPower,
  IconRefresh,
  IconSettings,
  IconUserCircle,
} from "@tabler/icons-react";
import type { ComponentType } from "react";
import attention from "../../assets/tray/attention-128.png";
import none from "../../assets/tray/none-128.png";
import paused from "../../assets/tray/paused-128.png";
import signedOut from "../../assets/tray/signed_out-128.png";
import stopped from "../../assets/tray/stopped-128.png";
import syncing from "../../assets/tray/syncing-128.png";
import waiting from "../../assets/tray/waiting-128.png";
import type { TrayBadge } from "../../lib/ipc";

/** The tray icon with its status badge, as the taskbar draws it. */
export const BADGE_IMAGES: Record<TrayBadge, string> = {
  attention,
  none,
  paused,
  signed_out: signedOut,
  stopped,
  syncing,
  waiting,
};

/** Icons by `MenuAction` id. The empty id is the information row, which tells the next sync. */
export const ACTION_ICONS: Record<string, ComponentType<{ size?: number; stroke?: number }>> = {
  "": IconClock,
  check_in_linkedin: IconPlugConnected,
  connect_linkedin: IconPlugConnected,
  open_bondery: IconExternalLink,
  pause: IconPlayerPause,
  quit: IconPower,
  reconnect_linkedin: IconPlugConnected,
  restart_to_update: IconDownload,
  resume: IconPlayerPlay,
  settings: IconSettings,
  sign_in: IconUserCircle,
  sign_in_linkedin: IconPlugConnected,
  sync_now: IconRefresh,
  update_now: IconDownload,
};
