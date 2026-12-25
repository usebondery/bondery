import type { MainView, ViewTarget } from "../lib/ipc";
import { useAppPlatform } from "../lib/useAppPlatform";
import { useMainView } from "../lib/useMainView";
import classes from "./BridgeApp.module.css";
import { ConnectWindow } from "./connect/ConnectWindow";
import { DoneWindow } from "./done/DoneWindow";
import { SetupFrame } from "./main/SetupFrame";
import { TitleBar } from "./main/TitleBar";
import { SettingsView } from "./settings/SettingsView";
import { WelcomeWindow } from "./welcome/WelcomeWindow";

const SETUP_VIEWS = ["welcome", "connect", "done"] as const;

type SetupViewName = (typeof SETUP_VIEWS)[number];

function BridgeApp() {
  const { target, navigate } = useMainView();
  const platform = useAppPlatform();

  const setup = target !== null && isSetup(target.view);

  return (
    <div className={classes["app"]}>
      <TitleBar platform={platform} setup={setup} sidebar={target !== null && !setup} />
      <div className={classes["body"]}>
        {target === null ? null : <View navigate={navigate} target={target} />}
      </div>
    </div>
  );
}

function View({ navigate, target }: { navigate: (view: MainView) => void; target: ViewTarget }) {
  if (isSetup(target.view)) {
    // One frame for the three views, so the panel never remounts.
    return (
      <SetupFrame>
        <SetupView view={target.view} />
      </SetupFrame>
    );
  }
  return (
    <SettingsView
      notice={target.linkedinConnectedNotice}
      onNavigate={navigate}
      page={target.view}
    />
  );
}

function SetupView({ view }: { view: SetupViewName }) {
  if (view === "welcome") {
    return <WelcomeWindow />;
  }
  return view === "connect" ? <ConnectWindow /> : <DoneWindow />;
}

function isSetup(view: MainView): view is SetupViewName {
  return (SETUP_VIEWS as readonly MainView[]).includes(view);
}

export { BridgeApp };
