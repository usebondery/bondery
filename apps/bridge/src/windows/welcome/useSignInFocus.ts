import { type RefObject, useEffect, useRef } from "react";

/** How the user got to a sign-in screen. */
type Arrival = "open" | "back" | "cancel";

interface SignInFocus {
  arrival: Arrival;
  checking: boolean;
  /** The code on screen, or null. A new one takes focus. */
  errorCode: string | null;
  errorTarget: RefObject<HTMLElement | null>;
  /** Where focus goes when the screen opens. */
  home: RefObject<HTMLElement | null>;
  primary: RefObject<HTMLElement | null>;
  secondary: RefObject<HTMLElement | null>;
}

function useSignInFocus({
  arrival,
  checking,
  errorCode,
  errorTarget,
  home,
  primary,
  secondary,
}: SignInFocus) {
  const wasChecking = useRef(checking);
  const opened = useRef<boolean>(false);

  useEffect(() => {
    if (!opened.current) {
      opened.current = true;
      const byArrival = { back: secondary, cancel: primary, open: home };
      byArrival[arrival].current?.focus();
    }
  }, [arrival, home, primary, secondary]);

  useEffect(() => {
    if (errorCode !== null) {
      errorTarget.current?.focus();
    }
  }, [errorCode, errorTarget]);

  useEffect(() => {
    const active = document.activeElement;
    // The loading button cannot keep focus, so Cancel takes it.
    if (checking && (active === primary.current || active === document.body)) {
      secondary.current?.focus();
    }
    if (!checking && wasChecking.current && errorCode === null) {
      primary.current?.focus();
    }
    wasChecking.current = checking;
  }, [checking, errorCode, primary, secondary]);
}

export type { Arrival };
export { useSignInFocus };
