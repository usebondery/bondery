"use client";

import {
  BONDERY_NOTIFICATIONS_PROPS,
  bonderyTheme,
  CodeHighlightProvider,
} from "@bondery/mantine-next";
import { MantineProvider, v8CssVariablesResolver } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import type { ReactNode } from "react";
import { useThemePreference } from "@/lib/theme/ThemePreferenceProvider";
import { themeCookieManager } from "@/lib/theme/theme-cookie-manager";

/**
 * Mantine, notifications, and code highlighting. Every website page renders inside this.
 * The color scheme comes from the `bondery-theme` cookie, which the server read, so the server
 * render and the first client render agree.
 */
export function MantineShell({ children }: { children: ReactNode }) {
  const preference = useThemePreference();

  return (
    <MantineProvider
      colorSchemeManager={themeCookieManager}
      cssVariablesResolver={v8CssVariablesResolver}
      defaultColorScheme={preference}
      theme={bonderyTheme}
    >
      <Notifications {...BONDERY_NOTIFICATIONS_PROPS} />
      <CodeHighlightProvider>{children}</CodeHighlightProvider>
    </MantineProvider>
  );
}
