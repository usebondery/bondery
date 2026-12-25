import { detachPromise } from "@bondery/helpers/async";
import { useEffect } from "react";
import bridgeI18n from "./i18n/i18n";
import { uiPreferences } from "./ipc";
import { useBridgeRead } from "./useBridgeSnapshot";

/**
 * Follow the language that the core stores. Both webviews run this, so a choice made in one
 * reaches the other through `bridge-changed`.
 */
export function useLanguageSync(): void {
  const { data } = useBridgeRead(uiPreferences);
  const language = data?.language;

  useEffect(() => {
    if (language !== undefined && language !== bridgeI18n.language) {
      detachPromise(bridgeI18n.changeLanguage(language));
    }
  }, [language]);
}
