import { BRAND_STATUS_COLORS } from "@bondery/branding/colors";
import attention from "../../assets/tray/attention-128.png";
import none from "../../assets/tray/none-128.png";
import paused from "../../assets/tray/paused-128.png";
import stopped from "../../assets/tray/stopped-128.png";
import syncing from "../../assets/tray/syncing-128.png";
import waiting from "../../assets/tray/waiting-128.png";
import type { TrayBadge } from "../../lib/ipc";

interface BadgeLook {
  /** Sidebar dot. Null draws none. */
  color: string | null;
  /** The tray image of the badge. */
  image: string;
}

export const BADGES: Record<TrayBadge, BadgeLook> = {
  attention: { color: BRAND_STATUS_COLORS.warning, image: attention },
  none: { color: null, image: none },
  paused: { color: BRAND_STATUS_COLORS.neutral, image: paused },
  stopped: { color: BRAND_STATUS_COLORS.danger, image: stopped },
  syncing: { color: BRAND_STATUS_COLORS.info, image: syncing },
  waiting: { color: BRAND_STATUS_COLORS.neutral, image: waiting },
};
