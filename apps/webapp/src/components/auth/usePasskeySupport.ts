import { useSyncExternalStore } from "react";
import { isWebAuthnSupported } from "@/lib/auth/passkey-support";

/** Browser capabilities never change while the page is open, so there is nothing to subscribe to. */
const subscribeToNothing = () => () => undefined;

/**
 * The server cannot probe the browser, so it renders the passkey option. The client
 * then reads the real capability without an extra effect and state update.
 */
export function usePasskeySupport(): boolean {
  return useSyncExternalStore(subscribeToNothing, isWebAuthnSupported, () => true);
}
