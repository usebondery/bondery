import { detachPromise } from "@bondery/helpers/async";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useCallback, useEffect, useState } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import {
  connectLinkedInCancel,
  connectLinkedInHere,
  connectLinkedInShow,
  connectLinkedInStart,
  connectLinkedInStay,
  connectLinkedInSwitch,
  openLinkedInPassword,
  type WindowSnapshot,
  windowSnapshot,
} from "../../lib/ipc";
import { WindowHeading } from "../WindowHeading";
import { ConnectPanel, type ConnectPhase } from "./ConnectPanel";

const PHASES = [
  "disclosure",
  "waiting",
  "closed",
  "wrong_account",
  "connected",
  "elsewhere",
] as const;

function ConnectWindow() {
  const t = useBridgeTranslations();
  const [snapshot, setSnapshot] = useState<WindowSnapshot | null>(null);
  const reload = useCallback(() => {
    detachPromise(
      windowSnapshot().then(
        (next) => {
          setSnapshot(next);
        },
        () => undefined,
      ),
    );
  }, []);

  useEffect(() => {
    reload();
    const pending = listen("connect-phase", () => {
      reload();
    });
    return () => {
      detachPromise(pending.then((stop) => stop()));
    };
  }, [reload]);

  if (snapshot === null) {
    return <WindowHeading title={t("Connect.Title")} />;
  }

  return (
    <ConnectPanel
      computer={snapshot.connectComputer}
      host={snapshot.serverHost}
      name={snapshot.displayName}
      newName={snapshot.connectNewName}
      oldName={snapshot.connectOldName}
      onCancel={() => {
        detachPromise(connectLinkedInCancel().then(reload, reload));
      }}
      onConnectHere={() => {
        detachPromise(connectLinkedInHere().then(reload, reload));
      }}
      onContinue={() => {
        detachPromise(connectLinkedInStart().then(reload, reload));
      }}
      onNotNow={closeWindow}
      onSetPassword={() => {
        detachPromise(openLinkedInPassword());
      }}
      onShowWindow={() => {
        detachPromise(connectLinkedInShow().then(reload, reload));
      }}
      onStay={() => {
        detachPromise(connectLinkedInStay().then(reload, reload));
      }}
      onSwitch={() => {
        detachPromise(connectLinkedInSwitch().then(reload, reload));
      }}
      onTryAgain={() => {
        detachPromise(connectLinkedInStart().then(reload, reload));
      }}
      phase={connectPhase(snapshot.connectPhase)}
      statusLine={snapshot.statusLine}
    />
  );
}

function connectPhase(phase: string): ConnectPhase {
  if ((PHASES as readonly string[]).includes(phase)) {
    return phase as ConnectPhase;
  }
  return "disclosure";
}

function closeWindow() {
  detachPromise(getCurrentWindow().close());
}

export { ConnectWindow };
