import { detachPromise } from "@bondery/helpers/async";
import { useEffect } from "react";
import i18n from "../lib/i18n/i18n";
import { setUiLocale } from "../lib/ipc";
import { ConnectWindow } from "./connect/ConnectWindow";
import { DoneWindow } from "./done/DoneWindow";
import { SettingsWindow } from "./settings/SettingsWindow";
import { WelcomeWindow } from "./welcome/WelcomeWindow";

export function BridgeApp({ label }: { label: string }) {
  useEffect(() => {
    const locale = i18n.resolvedLanguage ?? i18n.language;
    detachPromise(setUiLocale(locale));
  }, []);

  if (label === "welcome") {
    return <WelcomeWindow />;
  }
  if (label === "connect") {
    return <ConnectWindow />;
  }
  if (label === "done") {
    return <DoneWindow />;
  }
  return <SettingsWindow />;
}
