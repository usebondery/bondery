import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { hideToast } from "../../lib/resultToast";
import { useSetupChrome } from "../main/setupContext";
import { useResultToast } from "../main/useResultToast";
import { useFocusOnOpen } from "../useFocusOnOpen";
import { Connected, ConnectedElsewhere, WaitingForLinkedIn, WrongAccount } from "./connectStates";
import { DisclosureStep } from "./DisclosureStep";

type ConnectPhase =
  | "disclosure"
  | "waiting"
  | "closed"
  | "wrong_account"
  | "connected"
  | "elsewhere";

const CONNECT_TOAST_ID = "bridge-connect";

interface ConnectPanelProps {
  computer?: string;
  name: string;
  newName?: string;
  oldName?: string;
  onCancel: () => void;
  onConnectHere: () => void;
  onContinue: () => void;
  onDone: () => void;
  onNotNow: () => void;
  onSetPassword: () => void;
  onShowWindow: () => void;
  onStay: () => void;
  onSwitch: () => void;
  phase: ConnectPhase;
  statusLine: string;
}

function ConnectPanel({
  computer = "",
  newName = "",
  oldName = "",
  phase,
  name,
  ...props
}: ConnectPanelProps) {
  useSetupChrome(2, name);
  const titleRef = useFocusOnOpen<HTMLHeadingElement>(phase);
  const state = { titleRef };
  const t = useBridgeTranslations();
  useResultToast(CONNECT_TOAST_ID, phase === "closed" ? t("Connect.Failed") : null);

  if (phase === "waiting") {
    return <WaitingForLinkedIn {...props} {...state} />;
  }
  if (phase === "wrong_account") {
    return <WrongAccount {...props} {...state} newName={newName} oldName={oldName} />;
  }
  if (phase === "elsewhere") {
    return <ConnectedElsewhere {...props} {...state} computer={computer} />;
  }
  if (phase === "connected") {
    return <Connected {...props} {...state} />;
  }
  return (
    <DisclosureStep
      {...props}
      {...state}
      onContinue={() => {
        hideToast(CONNECT_TOAST_ID);
        props.onContinue();
      }}
    />
  );
}

export type { ConnectPanelProps, ConnectPhase };
export { ConnectPanel };
