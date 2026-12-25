import { detachPromise } from "@bondery/helpers/async";
import { useCallback, useEffect, useRef, useState } from "react";
import { onBridgeChanged, windowSnapshot } from "./ipc";

/**
 * Read a value from Rust, then read it again on each `bridge-changed`.
 * `read` must keep the same identity between renders.
 *
 * `reload` resolves when the newest read has settled. `failed` is true when there is no value
 * to show because the newest read did not work.
 */
export function useBridgeRead<T>(read: () => Promise<T>): {
  data: T | null;
  failed: boolean;
  reload: () => Promise<void>;
} {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef({ count: 0, done: Promise.resolve() });

  const reload = useCallback((): Promise<void> => {
    latest.current.count += 1;
    const request = latest.current.count;
    const done = read().then(
      async (next) => {
        // A slow earlier read must not replace a newer one.
        if (request !== latest.current.count) {
          await latest.current.done;
          return;
        }
        setData(next);
        setFailed(false);
      },
      () => {
        if (request === latest.current.count) {
          setFailed(true);
        }
      },
    );
    latest.current.done = done;
    return done;
  }, [read]);

  useEffect(() => {
    const pending = onBridgeChanged(() => detachPromise(reload()));
    // Read after the listener exists, so no change falls between the two.
    detachPromise(pending.then(reload, reload));
    return () => {
      detachPromise(pending.then((stop) => stop()));
    };
  }, [reload]);

  return { data, failed: failed && data === null, reload };
}

export function useBridgeSnapshot() {
  const { data: snapshot, failed, reload } = useBridgeRead(windowSnapshot);
  return { failed, reload, snapshot };
}
