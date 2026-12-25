import { useState } from "react";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import type { WelcomeView } from "../../lib/ipc";
import { hideToast } from "../../lib/resultToast";
import { useSetupChrome } from "../main/setupContext";
import { useResultToast } from "../main/useResultToast";
import { DefaultServerStep } from "./DefaultServerStep";
import { MoveStep } from "./MoveStep";
import { OwnServerStep } from "./OwnServerStep";
import { type SignInFlow, signInError } from "./signInError";
import type { Arrival } from "./useSignInFocus";
import { WaitingStep } from "./WaitingStep";

interface WelcomePanelProps {
  copied: boolean;
  /** A command other than sign-in did not work. */
  onCancel: () => void;
  onContinueWithoutMove: () => void;
  onCopyLink: () => void;
  onOpenApplications: () => void;
  onOpenBrowser: () => void;
  /** Null signs in to the server of this build. */
  onSignIn: (address: string | null) => void;
  onUpdate: () => void;
  view: WelcomeView | null;
}

const SIGN_IN_TOAST_ID = "bridge-sign-in";

/**
 * The flow the screen opens on. An attempt tells it by its typed address. At rest, a stored
 * server that is not the build's own opens the address form.
 */
function openingFlow(view: WelcomeView): SignInFlow {
  // The binding also lets the field be absent.
  if ((view.typedAddress ?? null) !== null) {
    return "own";
  }
  return view.phase === "idle" && !view.defaultServer && view.serverAddress ? "own" : "default";
}

/** The error the view reports now. A cancelled sign-in is not one. */
function resultCode(view: WelcomeView, old: boolean): string | null {
  const reports = view.phase === "waiting" || (view.phase === "error" && !old);
  const code = reports ? (view.errorCode ?? null) : null;
  return code === "cancelled" ? null : code;
}

function WelcomePanel(props: WelcomePanelProps) {
  const { view, onSignIn } = props;
  useSetupChrome(view?.showMoveStep ? null : 1);
  const [chosen, setChosen] = useState<SignInFlow | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  // The view a new attempt started from. Its error is old until the next read.
  const [stale, setStale] = useState<WelcomeView | null>(null);
  const [arrival, setArrival] = useState<Arrival>("open");

  const t = useBridgeTranslations();
  const flow = view ? (chosen ?? openingFlow(view)) : "default";
  const code = view ? resultCode(view, dismissed || view === stale) : null;
  const result = code === null ? null : signInError(t, code, flow, view?.host ?? "");
  useResultToast(SIGN_IN_TOAST_ID, result?.place === "toast" ? result.text : null);

  if (view === null) {
    return null;
  }
  if (view.showMoveStep) {
    return <MoveStep {...props} />;
  }
  const cancel = () => {
    setArrival("cancel");
    props.onCancel();
  };
  if (view.phase === "waiting") {
    return (
      <WaitingStep
        {...props}
        onCancel={cancel}
        onOpenBrowser={() => {
          hideToast(SIGN_IN_TOAST_ID);
          props.onOpenBrowser();
        }}
      />
    );
  }

  const shared = {
    arrival,
    checking: view.phase === "checking",
    errorCode: view.phase === "error" ? code : null,
    onCancel: cancel,
    onUpdate: props.onUpdate,
  };
  const signIn = (address: string | null) => {
    setChosen(flow);
    setDismissed(false);
    setStale(view);
    hideToast(SIGN_IN_TOAST_ID);
    setArrival("open");
    onSignIn(address);
  };
  const switchFlow = (next: SignInFlow, how: Arrival) => {
    setChosen(next);
    setDismissed(true);
    setArrival(how);
  };

  if (flow === "default") {
    return (
      <DefaultServerStep
        {...shared}
        onSignIn={() => signIn(null)}
        onUseOwnServer={() => switchFlow("own", "open")}
      />
    );
  }
  return (
    <OwnServerStep
      {...shared}
      address={typed ?? view.typedAddress ?? (view.defaultServer ? "" : view.serverAddress)}
      host={view.host}
      onAddress={(value) => {
        setTyped(value);
        setDismissed(true);
      }}
      onBack={() => switchFlow("default", "back")}
      onSignIn={signIn}
    />
  );
}

export type { WelcomePanelProps };
export { WelcomePanel };
