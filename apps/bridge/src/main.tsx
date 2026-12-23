import { getCurrentWindow } from "@tauri-apps/api/window";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@mantine/core/styles.css";
import "@bondery/mantine-next/styles";
import "./lib/i18n/i18n";
import { AppProviders } from "./lib/ui/AppProviders";
import { BridgeApp } from "./windows/BridgeApp";

const root = document.querySelector("#root");
if (root === null) {
  throw new Error("The window root is missing.");
}

createRoot(root).render(
  <StrictMode>
    <AppProviders>
      <BridgeApp label={getCurrentWindow().label} />
    </AppProviders>
  </StrictMode>,
);
