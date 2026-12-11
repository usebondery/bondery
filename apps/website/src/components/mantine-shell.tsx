"use client";

import {
  BONDERY_NOTIFICATIONS_PROPS,
  bonderyTheme,
  CodeHighlightProvider,
} from "@bondery/mantine-next";
import { MantineProvider, v8CssVariablesResolver } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import type { ReactNode } from "react";

/** Mantine, notifications, and code highlighting. Every website page renders inside this. */
export function MantineShell({ children }: { children: ReactNode }) {
  return (
    <MantineProvider
      cssVariablesResolver={v8CssVariablesResolver}
      defaultColorScheme="auto"
      theme={bonderyTheme}
    >
      <Notifications {...BONDERY_NOTIFICATIONS_PROPS} />
      <CodeHighlightProvider>{children}</CodeHighlightProvider>
    </MantineProvider>
  );
}
