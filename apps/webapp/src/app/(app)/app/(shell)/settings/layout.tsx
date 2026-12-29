import { type ReactNode, Suspense } from "react";
import { preloadWebNamespaces } from "@/lib/i18n/preloadNamespaces.server";
import { resolveLocaleSettings } from "@/lib/i18n/resolveLocaleSettings";
import {
  SettingsMenuSkeleton,
  SettingsSectionSkeleton,
} from "./components/chrome/settingsSkeletons";
import { SettingsFrame } from "./components/nav/SettingsFrame";
import { SettingsLoader } from "./SettingsLoader";

const PRELOAD_GROUPS = ["web.settings"] as const;

export default async function SettingsRouteLayout({ children }: { children: ReactNode }) {
  const { locale } = await resolveLocaleSettings();
  await preloadWebNamespaces(locale, [...PRELOAD_GROUPS]);

  return (
    <Suspense
      fallback={
        <SettingsFrame menu={<SettingsMenuSkeleton />}>
          <SettingsSectionSkeleton />
        </SettingsFrame>
      }
    >
      <SettingsLoader>{children}</SettingsLoader>
    </Suspense>
  );
}
