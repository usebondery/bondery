"use client";

import { createContext, type ReactNode, useContext } from "react";
import { DEFAULT_THEME_PREFERENCE, type ThemePreference } from "@/lib/theme/theme-preference";

const ThemePreferenceContext = createContext<ThemePreference>(DEFAULT_THEME_PREFERENCE);

/**
 * Hands the preference that the root layout read from the cookie to `MantineShell`, which three
 * layouts and the not-found page render. One provider at the root replaces a prop on each of them.
 */
export function ThemePreferenceProvider({
  children,
  preference,
}: {
  children: ReactNode;
  preference: ThemePreference;
}) {
  return <ThemePreferenceContext value={preference}>{children}</ThemePreferenceContext>;
}

/** The theme preference of this request, as the server read it from the cookie. */
export function useThemePreference(): ThemePreference {
  return useContext(ThemePreferenceContext);
}
