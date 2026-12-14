import type { MantineColorSchemeManager } from "@mantine/core";
import {
  isThemePreference,
  THEME_COOKIE_NAME,
  THEME_COOKIE_OPTIONS,
  type ThemePreference,
} from "@/lib/theme/theme-preference";

function reportWriteError(error: unknown): void {
  // biome-ignore lint/suspicious/noConsole: a failed write is not user-visible, so the console is the only report.
  console.warn("The browser did not store the theme preference.", error);
}

/**
 * Browser side of the theme cookie, as a Mantine color scheme manager.
 *
 * The server reads the cookie and passes the preference to `MantineProvider` as its default, so
 * `get` needs no cookie read: the Cookie Store API is async, and the default already is the
 * stored value. After a visitor changes the theme, `get` returns the new value, so a layout that
 * remounts during client navigation keeps it before the next request carries the new cookie.
 *
 * Writes use the Cookie Store API (Baseline in every browser we target, checked with caniuse).
 * It is only available in a secure context. Without it the choice lasts for the page session and
 * is not stored.
 */
export function createThemeCookieManager(): MantineColorSchemeManager {
  /** Last value set here or seen from another tab. Unset until then. */
  let known: ThemePreference | undefined;
  let handleChange: ((event: CookieChangeEvent) => void) | undefined;

  const cookieStore = (): CookieStore | undefined =>
    typeof window !== "undefined" && "cookieStore" in window ? window.cookieStore : undefined;

  return {
    clear: () => {
      known = undefined;
      cookieStore()
        ?.delete({ name: THEME_COOKIE_NAME, path: THEME_COOKIE_OPTIONS.path })
        .catch(reportWriteError);
    },
    get: (defaultValue) => (typeof window === "undefined" ? defaultValue : (known ?? defaultValue)),
    set: (value) => {
      if (!isThemePreference(value) || value === known) {
        return;
      }
      known = value;
      cookieStore()
        ?.set({
          expires: Date.now() + THEME_COOKIE_OPTIONS.lifetimeMs,
          name: THEME_COOKIE_NAME,
          path: THEME_COOKIE_OPTIONS.path,
          sameSite: THEME_COOKIE_OPTIONS.sameSite,
          value,
        })
        .catch(reportWriteError);
    },
    subscribe: (onUpdate) => {
      const store = cookieStore();
      if (!store) {
        return;
      }
      handleChange = (event) => {
        const change = event.changed.find((cookie) => cookie.name === THEME_COOKIE_NAME);
        // This tab's own writes also fire the event. `known` already holds that value.
        if (change && isThemePreference(change.value) && change.value !== known) {
          known = change.value;
          onUpdate(change.value);
        }
      };
      store.addEventListener("change", handleChange);
    },
    unsubscribe: () => {
      if (handleChange) {
        cookieStore()?.removeEventListener("change", handleChange);
        handleChange = undefined;
      }
    },
  };
}

/** One manager for the page: Mantine compares its functions by identity. */
export const themeCookieManager = createThemeCookieManager();
