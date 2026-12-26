import { BONDERY_NOTIFICATIONS_PROPS } from "@bondery/mantine-next/Notifications";
import { bonderyTheme } from "@bondery/mantine-next/theme";
import { dirForLocale } from "@bondery/schemas/locale";
import {
  DirectionProvider,
  MantineProvider,
  mergeThemeOverrides,
  v8CssVariablesResolver,
} from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useLanguageSync } from "../useLanguageSync";
import { styleNonce } from "./styleNonce";

/** Lexend has no Cyrillic and no Greek, so those locales take the system font. */
const FONT_FAMILY = 'Lexend, "Segoe UI", system-ui, sans-serif';

const theme = mergeThemeOverrides(bonderyTheme, {
  fontFamily: FONT_FAMILY,
  headings: { fontFamily: FONT_FAMILY },
});

interface AppProvidersProps {
  children: ReactNode;
  /** The toast host. The tray popup has none. */
  toasts?: boolean;
}

export function AppProviders({ children, toasts = true }: AppProvidersProps) {
  // `useTranslation` renders this again on each language change.
  const { language } = useTranslation().i18n;
  const direction = dirForLocale(language);
  useLanguageSync();

  // Mantine's DirectionProvider watches the `dir` attribute, so this also turns Mantine.
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = direction;
  }, [language, direction]);

  return (
    <DirectionProvider initialDirection={direction}>
      <MantineProvider
        cssVariablesResolver={v8CssVariablesResolver}
        defaultColorScheme="auto"
        getStyleNonce={styleNonce}
        theme={theme}
      >
        {toasts ? <Notifications {...BONDERY_NOTIFICATIONS_PROPS} /> : null}
        {children}
      </MantineProvider>
    </DirectionProvider>
  );
}
