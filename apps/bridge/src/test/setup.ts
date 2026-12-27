import { i18nConfig } from "@bondery/translations";
import { loadNamespace } from "@bondery/translations/loader";
import { notifications } from "@mantine/notifications";
import { cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { afterEach } from "vitest";

const bridge = loadNamespace("en", "Bridge");
const languages = loadNamespace("en", "Languages");

await i18n.use(initReactI18next).init({
  defaultNS: "Bridge",
  fallbackLng: "en",
  interpolation: i18nConfig.interpolation,
  keySeparator: i18nConfig.keySeparator,
  lng: "en",
  ns: ["Bridge", "Languages"],
  nsSeparator: i18nConfig.nsSeparator,
  resources: { en: { Bridge: bridge, Languages: languages } },
});

afterEach(() => {
  // The toast store outlives a test.
  notifications.clean();
  cleanup();
});

// jsdom has no media queries. Every query reads as not matched.
window.matchMedia ??= (query: string) =>
  ({
    addEventListener: () => undefined,
    matches: false,
    media: query,
    removeEventListener: () => undefined,
  }) as unknown as MediaQueryList;

// jsdom has no layout, so there is nothing to observe. The segmented control asks for it.
const idle = () => undefined;
window.ResizeObserver ??= function resizeObserverStub() {
  return { disconnect: idle, observe: idle, unobserve: idle };
} as unknown as typeof ResizeObserver;
window.IntersectionObserver ??= function intersectionObserverStub() {
  return { disconnect: idle, observe: idle, takeRecords: () => [], unobserve: idle };
} as unknown as typeof IntersectionObserver;
// The language list scrolls to the selected option.
Element.prototype.scrollIntoView ??= () => undefined;
