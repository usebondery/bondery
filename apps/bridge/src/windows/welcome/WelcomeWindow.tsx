import { detachPromise } from "@bondery/helpers/async";
import { useEffect, useState } from "react";
import {
  cancelSignIn,
  continueWithoutMove,
  openApplicationsFolder,
  openDownload,
  openSignInLink,
  startSignIn,
  welcomeView,
} from "../../lib/ipc";
import { useBridgeRead } from "../../lib/useBridgeSnapshot";
import { useCommand } from "../main/useCommand";
import { WelcomePanel } from "./WelcomePanel";

const COPIED_MS = 4000;

export function WelcomeWindow() {
  const { data: view, reload } = useBridgeRead(welcomeView);
  const [copied, setCopied] = useState(false);
  const run = useCommand(reload);

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <WelcomePanel
      copied={copied}
      onCancel={() => {
        detachPromise(cancelSignIn());
      }}
      onContinueWithoutMove={() => {
        run(continueWithoutMove);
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
        run(openApplicationsFolder);
      }}
      onOpenBrowser={() => {
        detachPromise(openSignInLink());
      }}
      onSignIn={(address) => {
        setCopied(false);
        // The view carries the reason of a failed sign-in, so a rejection only reloads.
        detachPromise(startSignIn(address ?? undefined).then(reload, reload));
      }}
      onUpdate={() => {
        detachPromise(openDownload());
      }}
      view={view}
    />
  );
}
