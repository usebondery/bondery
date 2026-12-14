import { bonderyTheme } from "@bondery/mantine-next/theme";
import { dirForLocale } from "@bondery/schemas/locale";
import { DirectionProvider, MantineProvider, v8CssVariablesResolver } from "@mantine/core";
import type { ReactNode } from "react";
import { useEffect } from "react";
import i18n from "../i18n/i18n";

export function AppProviders({ children }: { children: ReactNode }) {
  const direction = dirForLocale(i18n.language);

  useEffect(() => {
    document.documentElement.lang = i18n.language;
    document.documentElement.dir = direction;
  }, [direction]);

  return (
    <DirectionProvider initialDirection={direction}>
      <MantineProvider
        cssVariablesResolver={v8CssVariablesResolver}
        defaultColorScheme="auto"
        theme={bonderyTheme}
      >
        {children}
      </MantineProvider>
    </DirectionProvider>
  );
}
