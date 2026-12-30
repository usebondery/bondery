import { BonderyIcon, ConnectAppLogo } from "@bondery/branding/react";
import { Box } from "@mantine/core";
import { IconArrowsLeftRight, IconPuzzleFilled } from "@tabler/icons-react";
import type { ConnectApp } from "@/lib/auth/oauth-client-app";
import classes from "./ConnectArt.module.css";

type ConnectArtState = "connected" | "connecting" | "failed" | "idle";

type ConnectArtProps = {
  /** The app that connects. An app that we do not know gets a star. */
  app?: ConnectApp;
  state: ConnectArtState;
};

/** The star for an app that we do not know. */
function Star() {
  return (
    <svg aria-hidden="true" className={classes["star"]} viewBox="14 10.6 33 33">
      <path d="M28 16.5c.8-2.6 4.4-2.6 5.2 0 1.3 4.3 3.7 6.7 8 8 2.6.8 2.6 4.4 0 5.2-4.3 1.3-6.7 3.7-8 8-.8 2.6-4.4 2.6-5.2 0-1.3-4.3-3.7-6.7-8-8-2.6-.8-2.6-4.4 0-5.2 4.3-1.3 6.7-3.7 8-8z" />
    </svg>
  );
}

function AppMark({ app }: { app: ConnectApp | undefined }) {
  if (app === undefined) {
    return <Star />;
  }
  if (app === "browser-extension") {
    return <IconPuzzleFilled aria-hidden className={classes["star"]} />;
  }
  return <ConnectAppLogo app={app} className={classes["logo"]} />;
}

/**
 * Decorative: the app and Bondery with a line between them. Dots run along the line while they
 * connect. Then the line closes, and its middle becomes a green check or a red cross.
 */
export function ConnectArt({ app, state }: ConnectArtProps) {
  return (
    <Box aria-hidden className={classes["root"]} data-testid="connect-art" mod={{ state }}>
      <span className={classes["tile"]}>
        <AppMark app={app} />
      </span>
      <span className={classes["track"]}>
        <span className={classes["dots"]} />
        <span className={classes["line"]} />
        <span className={classes["node"]}>
          <IconArrowsLeftRight className={classes["arrows"]} stroke={2.2} />
          <span className={classes["result"]}>
            <svg aria-hidden="true" className={classes["mark"]} viewBox="0 0 24 24">
              {state === "failed" ? (
                <path d="M8 8l8 8M16 8l-8 8" />
              ) : (
                <path className={classes["check"]} d="M6.5 12.5l3.7 3.7 7.3-7.8" pathLength={1} />
              )}
            </svg>
          </span>
        </span>
      </span>
      <span className={classes["tile"]}>
        <BonderyIcon className={classes["logo"]} />
      </span>
    </Box>
  );
}

export type { ConnectArtProps, ConnectArtState };
