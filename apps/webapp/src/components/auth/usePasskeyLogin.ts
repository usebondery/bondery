import { useEffect, useState } from "react";
import type { WebappAuthClient } from "@/lib/auth/client";
import { notifyPasskeyLoginError } from "@/lib/auth/notify-passkey-login-error";
import { classifyPasskeyCeremonyError } from "@/lib/auth/passkey-ceremony";
import { useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import type { LockState } from "./LockArt";
import type { LoginBusyAction } from "./LoginProviderButtons";

/** Milliseconds until the last picture of each answer. `LockArt.module.css` has the motion. */
const OPEN_MS = 700;
const DENIED_MS = 450;

type PasskeyLoginOptions = {
  authClient: WebappAuthClient;
  /** Runs before the browser asks for the passkey. */
  onStart?: () => Promise<void>;
  /** The page to open next. `null` when the login does not count and the user knows why. */
  resolveTarget: (data: unknown) => Promise<string | null> | string;
  setBusyAction: (action: LoginBusyAction) => void;
};

/** The lock has to finish before the page goes away. Without motion there is nothing to see. */
function waitForLock(milliseconds: number): Promise<void> {
  const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return new Promise((resolve) => {
    setTimeout(resolve, isStill ? 0 : milliseconds);
  });
}

/** Logs in with a passkey, and says what the lock in the panel shows. */
export function usePasskeyLogin({
  authClient,
  onStart,
  resolveTarget,
  setBusyAction,
}: PasskeyLoginOptions) {
  const t = useLoginPageTranslations();
  const [lock, setLock] = useState<LockState | null>(null);

  // After a login the lock stays open while the next page loads. The Back button can bring this
  // page back as it was, so it starts again.
  useEffect(() => {
    const restart = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setLock(null);
        setBusyAction(null);
      }
    };
    window.addEventListener("pageshow", restart);
    return () => window.removeEventListener("pageshow", restart);
  }, [setBusyAction]);

  const deny = async () => {
    setBusyAction(null);
    setLock("denied");
    await waitForLock(DENIED_MS);
    // A new try can be running already.
    setLock((current) => (current === "denied" ? null : current));
  };

  const fail = async (error: unknown) => {
    notifyPasskeyLoginError(error, t);
    if (classifyPasskeyCeremonyError(error) === "cancel") {
      setBusyAction(null);
      setLock(null);
      return;
    }
    await deny();
  };

  const logInWithPasskey = async () => {
    setBusyAction("passkey");
    setLock("waiting");

    try {
      await onStart?.();
      const { data, error } = await authClient.signIn.passkey();
      if (error) {
        await fail(error);
        return;
      }

      const target = await resolveTarget(data);
      if (target === null) {
        await deny();
        return;
      }

      setLock("open");
      await waitForLock(OPEN_MS);
      window.location.assign(target);
    } catch (error) {
      await fail(error);
    }
  };

  return { lock, logInWithPasskey };
}
