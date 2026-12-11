import { STORE_BADGES, type StoreBadgeName } from "@bondery/branding";
import { Box, UnstyledButton } from "@mantine/core";
import type { ReactElement } from "react";
import { badgeWidth } from "#StoreBadgeButton/badgeWidth.js";

/** Google Play asks for a badge at least this tall. */
const DEFAULT_BADGE_HEIGHT_PX = 44;

const DEFAULT_LABELS: Record<StoreBadgeName, string> = {
  "f-droid": "Get it on F-Droid",
  "google-play": "Get it on Google Play",
};

interface StoreBadgeButtonProps {
  /** Height in px. The width follows the artwork. Default 44. */
  height?: number;
  /** The app's page in the store. Opens in a new tab. */
  href: string;
  /** Accessible name. The badge artwork is English, so the default is English too. */
  label?: string;
}

interface StoreBadgeLinkProps extends StoreBadgeButtonProps {
  store: StoreBadgeName;
}

/**
 * A store's own "Get it on" badge as a tappable link. It has the same press feel as every other
 * button (`button-scale-effect`) and a focus ring for the keyboard. The artwork is the store's and
 * must stay unchanged, so this component sizes it and never recolors it.
 *
 * Use `GooglePlayButton` or `FDroidButton`, not this.
 */
function StoreBadgeLink({
  height = DEFAULT_BADGE_HEIGHT_PX,
  href,
  label,
  store,
}: StoreBadgeLinkProps): ReactElement {
  const badge = STORE_BADGES[store];

  return (
    <UnstyledButton
      className="storeBadgeButton button-scale-effect"
      component="a"
      href={href}
      rel="noopener noreferrer"
      target="_blank"
    >
      <Box
        alt={label ?? DEFAULT_LABELS[store]}
        component="img"
        height={height}
        src={badge.src}
        width={badgeWidth(height, badge)}
      />
    </UnstyledButton>
  );
}

export { type StoreBadgeButtonProps, StoreBadgeLink };
