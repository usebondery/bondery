import { detachPromise } from "@bondery/helpers/async";
import { useCallback } from "react";
import { hideToast, showFailedToast } from "../../lib/resultToast";

/** Run a command to Rust. A toast says when it did not work. */
export function useCommand(reload?: () => Promise<void> | void) {
  return useCallback(
    (command: () => Promise<unknown>) => {
      hideToast();
      detachPromise(
        command().then(
          () => reload?.(),
          () => {
            showFailedToast();
            return reload?.();
          },
        ),
      );
    },
    [reload],
  );
}
