import { detachPromise } from "@bondery/helpers/async";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useCallback, useEffect, useState } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { openLinkedInPassword, type WindowSnapshot, windowSnapshot } from "../../lib/ipc";
import { WindowHeading } from "../WindowHeading";
import { ConnectPanel } from "./ConnectPanel";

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
  }, [reload]);

  if (snapshot === null) {
    return <WindowHeading title={t("Connect.Title")} />;
  }

  return (
    <ConnectPanel
      host={snapshot.serverHost}
      name={snapshot.displayName}
      onCancel={closeWindow}
      onContinue={reload}
      onNotNow={closeWindow}
      onSetPassword={() => {
        detachPromise(openLinkedInPassword());
      }}
      onShowWindow={reload}
      onStay={reload}
      onSwitch={reload}
      onTryAgain={reload}
      phase={connectPhase(snapshot)}
      statusLine={snapshot.statusLine}
    />
  );
}

function connectPhase(snapshot: WindowSnapshot): "connected" | "disclosure" {
  if (snapshot.connectPhase === "connected") {
    return "connected";
  }
  return "disclosure";
}

function closeWindow() {
  detachPromise(getCurrentWindow().close());
}

export { ConnectWindow };
