import { setUiLanguage, setUiTheme, type ThemeChoice, uiPreferences } from "./ipc";
import { hideToast, showFailedToast } from "./resultToast";
import { useBridgeRead } from "./useBridgeSnapshot";

/**
 * The stored language and theme, for the Settings card. The UI holds no copy of its own: after
 * a save, or a failed save, it reads the core again.
 */
export function useUiPreferences() {
  const { data: preferences, reload } = useBridgeRead(uiPreferences);

  const save = async (write: () => Promise<unknown>) => {
    hideToast();
    try {
      await write();
    } catch {
      showFailedToast();
    }
    await reload();
  };

  return {
    preferences,
    setLanguage: (language: string) => save(() => setUiLanguage(language)),
    setTheme: (theme: ThemeChoice) => save(() => setUiTheme(theme)),
  };
}
