import type { ReactElement } from "react";
import { type StoreBadgeButtonProps, StoreBadgeLink } from "#StoreBadgeButton/StoreBadgeLink.js";

/** The "Get it on F-Droid" badge as a button. Link it to the app's F-Droid page. */
function FDroidButton(props: StoreBadgeButtonProps): ReactElement {
  return <StoreBadgeLink {...props} store="f-droid" />;
}

export { FDroidButton };
