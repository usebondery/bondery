import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@mantine/core/styles.css";
import "@bondery/mantine-next/styles";
import "./lib/i18n/i18n";
import { AppProviders } from "./lib/ui/AppProviders";
import { SettingsWindow } from "./settings/SettingsWindow";

const root = document.getElementById("root");
if (root === null) {
  throw new Error("The settings window root is missing.");
}

createRoot(root).render(
  <StrictMode>
    <AppProviders>
      <SettingsWindow />
    </AppProviders>
  </StrictMode>,
);
