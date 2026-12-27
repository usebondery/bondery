import { detachPromise } from "@bondery/helpers/async";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import "@bondery/mantine-next/styles";
import "./app.css";
import "flag-icons/css/flag-icons.min.css";
import bridgeI18n from "./lib/i18n/i18n";
import { uiPreferences } from "./lib/ipc";
import { AppProviders } from "./lib/ui/AppProviders";
import { shareStyleNonce } from "./lib/ui/styleNonce";
import { BridgeApp } from "./windows/BridgeApp";
import { TrayPopup } from "./windows/tray/TrayPopup";

const root = document.querySelector("#root");
if (root === null) {
  throw new Error("The window root is missing.");
}

/** The tray popup is its own small webview. Every other view lives in the main window. */
const tray = getCurrentWindow().label === "tray";
const view = tray ? <TrayPopup /> : <BridgeApp />;

/** Set the stored language before the first render, so no other language shows first. */
async function start(container: Element) {
  try {
    const { language } = await uiPreferences();
    await bridgeI18n.changeLanguage(language);
  } catch {
    // The system language of the webview stays.
  }
  createRoot(container).render(
    <StrictMode>
      <AppProviders toasts={!tray}>{view}</AppProviders>
    </StrictMode>,
  );
}

shareStyleNonce();
detachPromise(start(root));
