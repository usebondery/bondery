import { detachPromise } from "@bondery/helpers/async";
import { useCallback, useEffect, useState } from "react";
import { type MainView, mainView, navigateMain, onMainView, type ViewTarget } from "./ipc";

/**
 * The view of the main window. Rust opens views and decides which ones are allowed, so a move
 * inside the window asks Rust too.
 */
export function useMainView(): {
  navigate: (view: MainView) => void;
  target: ViewTarget | null;
} {
  const [target, setTarget] = useState<ViewTarget | null>(null);

  useEffect(() => {
    let active = true;
    let received = false;
    const pending = onMainView((next) => {
      received = true;
      if (active) {
        setTarget(next);
      }
    });
    const readFirst = () =>
      mainView().then((first) => {
        // An event that arrived during the read is newer than the answer.
        if (active && !received) {
          setTarget(first);
        }
      });
    // Listen first, then read, so no view is lost.
    detachPromise(pending.then(readFirst, readFirst));
    return () => {
      active = false;
      detachPromise(pending.then((stop) => stop()));
    };
  }, []);

  const navigate = useCallback((view: MainView) => {
    detachPromise(navigateMain(view).then(setTarget));
  }, []);

  return { navigate, target };
}
