import type { ReactElement } from "react";
import { type StoreBadgeButtonProps, StoreBadgeLink } from "#StoreBadgeButton/StoreBadgeLink.js";

/** The "Get it on Google Play" badge as a button. Link it to the app's Play Store page. */
function GooglePlayButton(props: StoreBadgeButtonProps): ReactElement {
  return <StoreBadgeLink {...props} store="google-play" />;
}

export { GooglePlayButton };
