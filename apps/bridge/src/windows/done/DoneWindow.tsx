import { detachPromise } from "@bondery/helpers/async";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useCallback, useEffect, useState } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import {
  offerAttentionTest,
  openImport,
  setAttention,
  setStartAtLogin,
  type WindowSnapshot,
  windowSnapshot,
} from "../../lib/ipc";
import { WindowHeading } from "../WindowHeading";
import { DonePanel } from "./DonePanel";

function DoneWindow() {
  const t = useBridgeTranslations();
  const [snapshot, setSnapshot] = useState<WindowSnapshot | null>(null);
  const reload = useCallback(() => {
    detachPromise(windowSnapshot().then(setSnapshot, () => undefined));
  }, []);

  useEffect(() => {
    reload();
    detachPromise(offerAttentionTest());
  }, [reload]);

  if (snapshot === null) {
    return <WindowHeading title={t("Done.Title")} />;
  }

  return (
    <DonePanel
      attention={snapshot.attention}
      name={snapshot.displayName}
      onAttention={(enabled) => {
        detachPromise(setAttention(enabled).then(reload));
      }}
      onDone={closeWindow}
      onImport={() => {
        detachPromise(openImport());
      }}
      onStartAtLogin={(enabled) => {
        detachPromise(setStartAtLogin(enabled).then(reload));
      }}
      platform={snapshot.platform}
      startAtLogin={snapshot.startAtLogin}
    />
  );
}

function closeWindow() {
  detachPromise(getCurrentWindow().close());
}

export { DoneWindow };
