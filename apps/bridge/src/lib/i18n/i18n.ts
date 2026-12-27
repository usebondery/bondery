import { detachPromise } from "@bondery/helpers/async";
import {
  coerceSupportedLocale,
  DEFAULT_LOCALE,
  i18nConfig,
  namespacesForPlatform,
  preloadGroup,
  SUPPORTED_LOCALES,
} from "@bondery/translations";
import { loadNamespace } from "@bondery/translations/loader";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

function resolveLocale(): string {
  const language = navigator.language.split("-")[0] ?? DEFAULT_LOCALE;
  return coerceSupportedLocale(language);
}

function buildShellResources() {
  const shellNamespaces = preloadGroup("bridge.shell");
  return Object.fromEntries(
    SUPPORTED_LOCALES.map((lng) => [
      lng,
      Object.fromEntries(
        shellNamespaces.map((namespace) => [namespace, loadNamespace(lng, namespace)]),
      ),
    ]),
  );
}

detachPromise(
  i18n.use(initReactI18next).init({
    defaultNS: i18nConfig.defaultNS,
    fallbackLng: i18nConfig.fallbackLng,
    interpolation: i18nConfig.interpolation,
    keySeparator: i18nConfig.keySeparator,
    lng: resolveLocale(),
    ns: namespacesForPlatform("bridge"),
    nsSeparator: i18nConfig.nsSeparator,
    partialBundledLanguages: true,
    resources: buildShellResources(),
  }),
);

const bridgeI18n = i18n;

export default bridgeI18n;
