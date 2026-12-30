import { useCallback, useRef } from "react";

/**
 * Screen readers hear a new step when its title takes focus. Only a step that the user
 * asked for moves focus, so the first paint of a page leaves it alone.
 */
export function useStepFocus() {
  const isRequestedRef = useRef(false);

  const headingRef = useCallback((node: HTMLHeadingElement | null) => {
    if (node && isRequestedRef.current) {
      isRequestedRef.current = false;
      node.focus();
    }
  }, []);

  const requestFocus = useCallback(() => {
    isRequestedRef.current = true;
  }, []);

  return { headingRef, requestFocus };
}
