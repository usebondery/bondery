import { detachPromise } from "@bondery/helpers/async";
import { useEffect, useState } from "react";
import {
  cancelSignIn,
  continueWithoutMove,
  openApplicationsFolder,
  openSignInLink,
  startSignIn,
  type WelcomeView,
  welcomeView,
} from "../../lib/ipc";
import { WelcomePanel } from "./WelcomePanel";

const SIGN_IN_POLL_MS = 400;

export function WelcomeWindow() {
  const [view, setView] = useState<WelcomeView | null>(null);
  const [copied, setCopied] = useState(false);
  const [hideError, setHideError] = useState(false);

  useEffect(() => {
    let active = true;
    const load = () => {
      detachPromise(
        welcomeView().then(
          (next) => {
            if (active) {
              setView(next);
            }
          },
          () => undefined,
        ),
      );
    };
    load();
    const timer = window.setInterval(load, SIGN_IN_POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const shown =
    view !== null && hideError && view.phase === "error" ? { ...view, phase: "idle" } : view;

  return (
    <WelcomePanel
      copied={copied}
      onCancel={() => {
        detachPromise(cancelSignIn());
      }}
      onContinueWithoutMove={() => {
        detachPromise(
          continueWithoutMove()
            .then(() => welcomeView())
            .then(setView, () => undefined),
        );
      }}
      onCopyLink={() => {
        const url = view?.signInUrl;
        if (url === null || url === undefined || url.length === 0) {
          return;
        }
        detachPromise(
          navigator.clipboard.writeText(url).then(() => {
            setCopied(true);
          }),
        );
      }}
      onOpenApplications={() => {
        detachPromise(openApplicationsFolder());
      }}
      onOpenBrowser={() => {
        detachPromise(openSignInLink());
      }}
      onSignIn={(address) => {
        setHideError(false);
        setCopied(false);
        detachPromise(startSignIn(address ?? undefined));
      }}
      onTryAgain={() => setHideError(true)}
      onUpdate={() => {
        detachPromise(
          welcomeView().then((next) => {
            setView(next);
          }),
        );
      }}
      view={shown}
    />
  );
}
