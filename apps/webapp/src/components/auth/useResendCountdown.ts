import { useCallback, useEffect, useState } from "react";

const RESEND_SECONDS = 20;
const TICK_MS = 1000;

/** Seconds until a login link can be sent again. */
export function useResendCountdown() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (seconds <= 0) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setSeconds((current) => Math.max(0, current - 1));
    }, TICK_MS);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [seconds]);

  const start = useCallback(() => {
    setSeconds(RESEND_SECONDS);
  }, []);

  return { seconds, start };
}
