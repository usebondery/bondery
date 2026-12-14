/**
 * The website theme preference and the cookie that stores it. Server and client both import this
 * module, so the name, the values and the cookie attributes have one definition.
 *
 * The cookie is host-only: no `Domain` attribute, so production, beta and the webapp never share
 * or overwrite it. It is a functional cookie that holds a display choice and nothing else.
 */

const DAYS_PER_YEAR = 365;
const MS_PER_DAY = 86_400_000;

export const THEME_PREFERENCES = ["light", "dark", "auto"] as const;

export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export const THEME_COOKIE_NAME = "bondery-theme";

/** What a visitor without a valid cookie gets: follow the operating system. */
export const DEFAULT_THEME_PREFERENCE: ThemePreference = "auto";

/**
 * Attributes of the cookie. `Domain` is absent on purpose (host-only). The Cookie Store API adds
 * `Secure` itself, and the cookie has no `HttpOnly` because the picker writes it in the browser.
 */
export const THEME_COOKIE_OPTIONS = {
  lifetimeMs: DAYS_PER_YEAR * MS_PER_DAY,
  path: "/",
  sameSite: "lax",
} as const;

export function isThemePreference(value: unknown): value is ThemePreference {
  return (THEME_PREFERENCES as readonly unknown[]).includes(value);
}

/** The preference a cookie value stands for. Missing, unknown or differently cased means `auto`. */
export function parseThemePreference(value: string | null | undefined): ThemePreference {
  return isThemePreference(value) ? value : DEFAULT_THEME_PREFERENCE;
}

/**
 * Value of `data-mantine-color-scheme` on `<html>` for the first server render. Only an explicit
 * choice is known on the server. `auto` depends on the operating system, so the attribute stays
 * unset and the Mantine script sets it before first paint.
 */
export function serverColorScheme(preference: ThemePreference): "light" | "dark" | undefined {
  return preference === "auto" ? undefined : preference;
}
