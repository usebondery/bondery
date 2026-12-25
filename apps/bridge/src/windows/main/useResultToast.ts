import { useEffect } from "react";
import { hideToast, showErrorToast } from "../../lib/resultToast";

/**
 * Show a result of the view as a toast while the view reports it. A reload with the same result
 * shows nothing new, and the toast goes when the result does.
 */
function useResultToast(id: string, message: string | null) {
  useEffect(() => {
    if (message === null) {
      return;
    }
    showErrorToast({ id, message });
    return () => hideToast(id);
  }, [id, message]);
}

export { useResultToast };
