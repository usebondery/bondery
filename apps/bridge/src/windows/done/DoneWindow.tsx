import { detachPromise } from "@bondery/helpers/async";
import { useEffect } from "react";
import {
  finishSetup,
  offerAttentionTest,
  openImport,
  setAttention,
  setStartAtLogin,
} from "../../lib/ipc";
import { useBridgeSnapshot } from "../../lib/useBridgeSnapshot";
import { useCommand } from "../main/useCommand";
import { DonePanel } from "./DonePanel";

function DoneWindow() {
  const { snapshot, reload } = useBridgeSnapshot();
  const run = useCommand();

  useEffect(() => {
    detachPromise(offerAttentionTest());
  }, []);

  // The read is local and short: the panel stays and the column is empty.
  if (snapshot === null) {
    return null;
  }

  return (
    <DonePanel
      accountName={snapshot.displayName}
      attention={snapshot.attention}
      name={snapshot.linkedinName}
      onAttention={setAttention}
      onDone={() => run(finishSetup)}
      onImport={() => run(openImport)}
      onStartAtLogin={setStartAtLogin}
      platform={snapshot.platform}
      reload={reload}
      startAtLogin={snapshot.startAtLogin}
    />
  );
}

export { DoneWindow };
