import { detachPromise } from "@bondery/helpers/async";
import { useMemo, useRef } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { runTrayAction, type TrayPopupView, trayPopupHide } from "../../lib/ipc";
import { PopupMenu } from "./PopupMenu";
import { usePopupHeight } from "./usePopupHeight";
import { useTrayView } from "./useTrayView";

const APP_NAME = "Bondery Bridge";

/** The Windows tray menu, in its own small window. Rust decides the rows. */
export function TrayPopup() {
  const t = useBridgeTranslations();
  const { failed, view } = useTrayView();
  const menuRef = useRef<HTMLDivElement>(null);
  // Without data from the core, the user can still open the settings and quit.
  const fallback = useMemo<TrayPopupView>(
    () => ({
      badge: "none",
      label: APP_NAME,
      line: null,
      rows: [
        { kind: "separator" },
        {
          enabled: true,
          id: "settings",
          kind: "action",
          label: t("Tray.Settings"),
          primary: false,
        },
        { kind: "separator" },
        { enabled: true, id: "quit", kind: "action", label: t("Tray.Quit"), primary: false },
      ],
      title: APP_NAME,
    }),
    [t],
  );
  const shown = failed ? fallback : view;
  usePopupHeight(menuRef, shown);

  if (shown === null) {
    return null;
  }

  return (
    <PopupMenu
      headerOpens={!failed}
      menuRef={menuRef}
      // Rust hides the popup before it runs the action.
      onAction={(id) => detachPromise(runTrayAction(id))}
      onClose={() => detachPromise(trayPopupHide())}
      view={shown}
    />
  );
}
