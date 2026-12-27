import { useCallback, useState } from "react";
import { hideToast, showFailedToast } from "./resultToast";

interface RowActionState {
  busy: boolean;
  /** The value a switch shows while it saves. */
  next: boolean | null;
}

const IDLE: RowActionState = { busy: false, next: null };

/**
 * Saving, failure toast and rollback of one settings control.
 *
 * `run` resolves to true when the action worked. A switch passes its new value, so it moves at
 * once. On failure the value is dropped, which puts the control back.
 */
export function useRowAction(reload?: () => Promise<void>) {
  const [state, setState] = useState<RowActionState>(IDLE);

  const run = useCallback(
    async (action: () => Promise<unknown>, next: boolean | null = null): Promise<boolean> => {
      hideToast();
      setState({ busy: true, next });
      try {
        await action();
      } catch {
        setState(IDLE);
        showFailedToast();
        return false;
      }
      // Keep the new value on screen until the page has read it back.
      await reload?.();
      setState(IDLE);
      return true;
    },
    [reload],
  );

  return { ...state, run };
}
