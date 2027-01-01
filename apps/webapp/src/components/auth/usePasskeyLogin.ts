import type { WebappAuthClient } from "@/lib/auth/client";
import { notifyPasskeyLoginError } from "@/lib/auth/notify-passkey-login-error";
import { classifyPasskeyCeremonyError } from "@/lib/auth/passkey-ceremony";
import { useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import type { LoginBusyAction } from "./LoginProviderButtons";
import type { Lock } from "./useLock";

type PasskeyLoginOptions = {
  authClient: WebappAuthClient;
  lock: Lock;
  /** Runs before the browser asks for the passkey. */
  onStart?: () => Promise<void>;
  /** The page to open next. `null` when the login does not count and the user knows why. */
  resolveTarget: (data: unknown) => Promise<string | null> | string;
  setBusyAction: (action: LoginBusyAction) => void;
};

/** Logs in with a passkey, and moves the lock in the panel. */
export function usePasskeyLogin({
  authClient,
  lock,
  onStart,
  resolveTarget,
  setBusyAction,
}: PasskeyLoginOptions) {
  const t = useLoginPageTranslations();

  const fail = async (error: unknown) => {
    notifyPasskeyLoginError(error, t);
    setBusyAction(null);
    if (classifyPasskeyCeremonyError(error) === "cancel") {
      lock.rest();
      return;
    }
    await lock.deny();
  };

  return async () => {
    setBusyAction("passkey");
    lock.wait();

    try {
      await onStart?.();
      const { data, error } = await authClient.signIn.passkey();
      if (error) {
        await fail(error);
        return;
      }

      const target = await resolveTarget(data);
      if (target === null) {
        setBusyAction(null);
        await lock.deny();
        return;
      }

      await lock.open();
      window.location.assign(target);
    } catch (error) {
      await fail(error);
    }
  };
}
