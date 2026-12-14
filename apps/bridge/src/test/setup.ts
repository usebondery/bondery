import { i18nConfig } from "@bondery/translations";
import { loadNamespace } from "@bondery/translations/loader";
import { cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { afterEach } from "vitest";

const bridge = loadNamespace("en", "Bridge");

await i18n.use(initReactI18next).init({
  defaultNS: "Bridge",
  fallbackLng: "en",
  interpolation: i18nConfig.interpolation,
  keySeparator: i18nConfig.keySeparator,
  lng: "en",
  ns: ["Bridge"],
  nsSeparator: i18nConfig.nsSeparator,
  resources: { en: { Bridge: bridge } },
});

afterEach(() => {
  window.location.hash = "";
  cleanup();
});
