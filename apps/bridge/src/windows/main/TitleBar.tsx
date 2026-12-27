import { BonderyIcon } from "@bondery/branding/react/BonderyIcon";
import { detachPromise } from "@bondery/helpers/async";
import { Text, UnstyledButton } from "@mantine/core";
import { IconMinus, IconSquare, IconSquares, IconX } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { isWindowMaximized, onWindowResized, windowControl } from "../../lib/ipc";
import classes from "./TitleBar.module.css";

const APP_NAME = "Bondery Bridge";
const ICON = { size: 14, stroke: 1.5 } as const;

interface TitleBarProps {
  platform: string | null;
  /** A setup view is under the bar: the bar lies over it. */
  setup?: boolean;
  /** The view under the bar has a sidebar, so the brand takes its width. */
  sidebar: boolean;
}

/** The painted title bar. Windows draws its own buttons here; macOS keeps the traffic lights. */
function TitleBar({ platform, setup = false, sidebar }: TitleBarProps) {
  const unfocused = useWindowUnfocused();
  // macOS has no CSS drag region. The attribute counts only on the element that is pressed.
  const drag = platform === "macos" ? { "data-tauri-drag-region": true } : {};

  return (
    <header
      {...drag}
      className={classes["bar"]}
      data-platform={platform ?? undefined}
      data-setup={setup ? true : undefined}
      data-sidebar={sidebar || undefined}
      data-unfocused={unfocused || undefined}
    >
      <div {...drag} className={classes["brand"]}>
        <span className={classes["logo"]}>
          <BonderyIcon aria-hidden="true" height={18} width={18} />
        </span>
        <Text {...drag} className={classes["name"]} fw={500} size="sm" span>
          {APP_NAME}
        </Text>
      </div>
      <div {...drag} className={classes["spacer"]} />
      {platform === "windows" ? <WindowControls /> : null}
    </header>
  );
}

function WindowControls() {
  const t = useBridgeTranslations();
  const maximized = useWindowMaximized();

  // Native window buttons are not tab stops, so these are not either.
  return (
    <div className={classes["controls"]}>
      <UnstyledButton
        aria-label={t("Window.Minimize")}
        className={classes["control"]}
        onClick={() => detachPromise(windowControl("minimize"))}
        tabIndex={-1}
      >
        <IconMinus {...ICON} />
      </UnstyledButton>
      <UnstyledButton
        aria-label={maximized ? t("Window.Restore") : t("Window.Maximize")}
        className={classes["control"]}
        onClick={() => detachPromise(windowControl("toggle_maximize"))}
        tabIndex={-1}
      >
        {maximized ? <IconSquares {...ICON} /> : <IconSquare {...ICON} />}
      </UnstyledButton>
      <UnstyledButton
        aria-label={t("Window.Close")}
        className={classes["control"]}
        data-close
        onClick={() => detachPromise(windowControl("close"))}
        tabIndex={-1}
      >
        <IconX {...ICON} />
      </UnstyledButton>
    </div>
  );
}

function useWindowMaximized(): boolean {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const read = () => detachPromise(isWindowMaximized().then(setMaximized));
    read();
    const pending = onWindowResized(read);
    return () => {
      detachPromise(pending.then((stop) => stop()));
    };
  }, []);

  return maximized;
}

function useWindowUnfocused(): boolean {
  const [unfocused, setUnfocused] = useState(false);

  useEffect(() => {
    const onFocus = () => setUnfocused(false);
    const onBlur = () => setUnfocused(true);
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  return unfocused;
}

export type { TitleBarProps };
export { TitleBar };
