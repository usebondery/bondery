import attention from "../../assets/tray/attention-128.png";
import none from "../../assets/tray/none-128.png";
import paused from "../../assets/tray/paused-128.png";
import signedOut from "../../assets/tray/signed_out-128.png";
import stopped from "../../assets/tray/stopped-128.png";
import syncing from "../../assets/tray/syncing-128.png";
import waiting from "../../assets/tray/waiting-128.png";
import type { TrayBadge } from "../../lib/ipc";

const GREY = "#6B7280";

interface BadgeLook {
  /** Sidebar dot. Null draws none. */
  color: string | null;
  /** The tray image of the badge. */
  image: string;
}

export const BADGES: Record<TrayBadge, BadgeLook> = {
  attention: { color: "#D97706", image: attention },
  none: { color: null, image: none },
  paused: { color: GREY, image: paused },
  signed_out: { color: GREY, image: signedOut },
  stopped: { color: "#DC2626", image: stopped },
  syncing: { color: "#2563EB", image: syncing },
  waiting: { color: GREY, image: waiting },
};
