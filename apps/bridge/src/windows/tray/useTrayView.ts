import { detachPromise } from "@bondery/helpers/async";
import { useCallback, useEffect, useRef, useState } from "react";
import { onBridgeChanged, type TrayPopupView, trayPopupView } from "../../lib/ipc";

/**
 * The popup's rows. Rust is read again on each `bridge-changed` and each time the popup gets
 * focus, because text such as the next sync time depends on the clock.
 *
 * `failed` is true only while there is nothing to show. A later failed read keeps the last view.
 */
export function useTrayView(): { failed: boolean; view: TrayPopupView | null } {
  const [state, setState] = useState<{ failed: boolean; view: TrayPopupView | null }>({
    failed: false,
    view: null,
  });
  const latest = useRef(0);

  const reload = useCallback(() => {
    latest.current += 1;
    const request = latest.current;
    // A slow earlier read must not replace a newer one.
    const isLatest = () => request === latest.current;
    detachPromise(
      trayPopupView().then(
        (view) => {
          if (isLatest()) {
            setState({ failed: false, view });
          }
        },
        () => {
          if (isLatest()) {
            setState((previous) => ({ failed: previous.view === null, view: previous.view }));
          }
        },
      ),
    );
  }, []);

  useEffect(() => {
    const pending = onBridgeChanged(reload);
    window.addEventListener("focus", reload);
    // Read after the listener exists, so no change falls between the two.
    detachPromise(pending.then(reload, reload));
    return () => {
      window.removeEventListener("focus", reload);
      detachPromise(pending.then((stop) => stop()));
    };
  }, [reload]);

  return state;
}
