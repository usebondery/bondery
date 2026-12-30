import { dehydrate } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { getQueryClient } from "@/lib/query/client";
import {
  fetchSettings,
  prefetchApiKeys,
  prefetchCarddav,
  prefetchMcpConsents,
  prefetchMePerson,
  prefetchOAuthProviders,
  prefetchSubscription,
  prefetchTagsList,
} from "@/lib/query/prefetch";
import { StreamedHydrationBoundary } from "@/lib/query/StreamedHydrationBoundary";
import { SETTINGS_TAGS_PREVIEW } from "@/lib/query/settingsPageQueryParams";
import { SettingsFrame } from "./components/nav/SettingsFrame";
import { SettingsMenu } from "./components/nav/SettingsMenu";

/** Loads the data of the menu and of each section once, so a section opens without a wait. */
export async function SettingsLoader({ children }: { children: ReactNode }) {
  const queryClient = getQueryClient();

  await Promise.all([
    fetchSettings(queryClient),
    prefetchTagsList(queryClient, SETTINGS_TAGS_PREVIEW),
    prefetchMePerson(queryClient, "small"),
    prefetchApiKeys(queryClient),
    prefetchCarddav(queryClient),
    prefetchMcpConsents(queryClient),
    prefetchSubscription(queryClient),
    prefetchOAuthProviders(queryClient),
  ]);

  return (
    <StreamedHydrationBoundary state={dehydrate(queryClient)}>
      <SettingsFrame menu={<SettingsMenu />}>{children}</SettingsFrame>
    </StreamedHydrationBoundary>
  );
}
