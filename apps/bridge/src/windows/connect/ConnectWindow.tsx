import {
  connectLinkedInCancel,
  connectLinkedInHere,
  connectLinkedInShow,
  connectLinkedInStart,
  connectLinkedInStay,
  connectLinkedInSwitch,
  finishSetup,
  openLinkedInPassword,
  skipLinkedIn,
} from "../../lib/ipc";
import { useBridgeSnapshot } from "../../lib/useBridgeSnapshot";
import { useCommand } from "../main/useCommand";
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
  const { snapshot, reload } = useBridgeSnapshot();
  const run = useCommand(reload);

  // The read is local and short: the panel stays and the column is empty.
  if (snapshot === null) {
    return null;
  }

  return (
    <ConnectPanel
      computer={snapshot.connectComputer}
      name={snapshot.displayName}
      newName={snapshot.connectNewName}
      oldName={snapshot.connectOldName}
      onCancel={() => run(connectLinkedInCancel)}
      onConnectHere={() => run(connectLinkedInHere)}
      onContinue={() => run(connectLinkedInStart)}
      onDone={() => run(finishSetup)}
      onNotNow={() => run(skipLinkedIn)}
      onSetPassword={() => run(openLinkedInPassword)}
      onShowWindow={() => run(connectLinkedInShow)}
      onStay={() => run(connectLinkedInStay)}
      onSwitch={() => run(connectLinkedInSwitch)}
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

export { ConnectWindow };
