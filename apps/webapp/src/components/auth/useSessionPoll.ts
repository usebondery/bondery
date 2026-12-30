import { detachPromise } from "@bondery/helpers/async";
import { useEffect } from "react";
import type { WebappAuthClient } from "@/lib/auth/client";

const SESSION_POLL_MS = 4000;

type SessionPollOptions = {
  authClient: WebappAuthClient;
  continueUrl: string;
  isActive: boolean;
};

/** Moves this tab on after the login link is opened somewhere that shares the session. */
export function useSessionPoll({ authClient, continueUrl, isActive }: SessionPollOptions) {
  useEffect(() => {
    if (!isActive) {
      return;
    }

    const poll = window.setInterval(() => {
      detachPromise(
        authClient.getSession().then(({ data }) => {
          if (data?.session) {
            window.location.assign(continueUrl);
          }
        }),
      );
    }, SESSION_POLL_MS);

    return () => {
      window.clearInterval(poll);
    };
  }, [authClient, continueUrl, isActive]);
}
