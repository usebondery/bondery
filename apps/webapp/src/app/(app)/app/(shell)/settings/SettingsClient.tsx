"use client";

import { detachPromise } from "@bondery/helpers/async";
import { useQueryClient } from "@tanstack/react-query";
import type { Route } from "next";
import { notFound, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useFeature } from "@/hooks/useFeature";
import { syncSubscription } from "@/lib/api/domains/subscription";
import { CONFIRM_ACTION_PARAM, stripReconfirmSearchParam } from "@/lib/auth/reconfirm";
import { routeSettings } from "@/lib/navigation/route/settings";
import { type SettingsSectionId, settingsSectionForHash } from "@/lib/navigation/settingsSections";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";
import { useSettingsQuery } from "@/lib/query/hooks/useSettings";
import { useSubscriptionQuery } from "@/lib/query/hooks/useSubscription";
import { invalidateSubscription } from "@/lib/query/invalidation";
import { isPageLoadFailure } from "@/lib/query/pageLoadFailure";
import { SettingsRowsSkeleton } from "./components/chrome/settingsSkeletons";
import { SettingsSectionHeader } from "./components/nav/SettingsSectionHeader";
import { AdvancedSection } from "./components/sections/AdvancedSection";
import { ConnectionsSection } from "./components/sections/ConnectionsSection";
import { DestinationsSection } from "./components/sections/DestinationsSection";
import { PreferencesSection } from "./components/sections/PreferencesSection";
import { ProfileSection } from "./components/sections/ProfileSection";
import { SourcesSection } from "./components/sections/SourcesSection";
import { SubscriptionSection } from "./components/sections/SubscriptionSection";
import { TagsSection } from "./components/sections/TagsSection";
import { useHasSubscriptionSection } from "./hooks/useSettingsSections";
import { ReconfirmResume } from "./ReconfirmResume";

type McpHashGate = {
  locationKey: string;
  suppress: boolean;
};

let mcpHashGate: McpHashGate | undefined;
let mcpHashGateResetTimer: number | undefined;

/**
 * ReconfirmResume strips `action` in an effect. Keep the first read for that
 * location so a revoke return does not also open the MCP modal.
 */
function readSuppressMcpHashOpen(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  const locationKey = stripReconfirmSearchParam(window.location.href);
  if (mcpHashGate?.locationKey !== locationKey) {
    const action = new URLSearchParams(window.location.search).get(CONFIRM_ACTION_PARAM);
    mcpHashGate = {
      locationKey,
      suppress: action === "revoke_mcp_consent",
    };
  }

  return mcpHashGate.suppress;
}

/** Sends a hash link from the one-page Settings, such as `#ai-assistants`, to its section. */
function useSectionHashRedirect(isMenuPage: boolean) {
  const router = useRouter();

  useEffect(() => {
    const { hash, search } = window.location;
    const section = isMenuPage ? settingsSectionForHash(hash) : null;
    if (section) {
      router.replace(`${routeSettings(section)}${search}${hash}` as Route);
    }
  }, [isMenuPage, router]);
}

interface SettingsClientProps {
  /** `/app/settings`, where a phone shows only the menu. */
  isMenuPage?: boolean;
  section: SettingsSectionId;
}

/** One section of Settings with its title. */
export function SettingsClient({ isMenuPage = false, section }: SettingsClientProps) {
  useSectionHashRedirect(isMenuPage);
  const hasSubscription = useHasSubscriptionSection();
  const billing = useFeature("billing");
  const { apiBaseUrl } = useWebappRuntimeConfig();
  const suppressMcpHashOpen = readSuppressMcpHashOpen();
  const queryClient = useQueryClient();
  const { data, error, isError } = useSettingsQuery();
  const { data: subscription } = useSubscriptionQuery();

  useEffect(() => {
    if (mcpHashGateResetTimer !== undefined) {
      window.clearTimeout(mcpHashGateResetTimer);
      mcpHashGateResetTimer = undefined;
    }
    return () => {
      mcpHashGateResetTimer = window.setTimeout(() => {
        mcpHashGate = undefined;
        mcpHashGateResetTimer = undefined;
      }, 0);
    };
  }, []);

  useEffect(() => {
    // A deployment that sells nothing answers 404 on the sync route, so do not ask it.
    if (!billing.isAvailable) {
      return;
    }

    let cancelled = false;
    detachPromise(
      syncSubscription().then(async () => {
        if (!cancelled) {
          await invalidateSubscription(queryClient);
        }
      }),
      () => {
        // Settings already rendered from the DB mirror.
      },
    );
    return () => {
      cancelled = true;
    };
  }, [billing.isAvailable, queryClient]);

  if (isError && !data && isPageLoadFailure(error)) {
    throw error;
  }

  if (section === "subscription" && subscription && !hasSubscription) {
    notFound();
  }

  const renderSection = () => {
    switch (section) {
      case "profile":
        return <ProfileSection />;
      case "preferences":
        return <PreferencesSection />;
      case "tags":
        return <TagsSection />;
      case "subscription":
        return <SubscriptionSection />;
      case "advanced":
        return <AdvancedSection />;
      case "sources":
        return <SourcesSection />;
      case "destinations":
        return <DestinationsSection />;
      case "connections":
        return (
          <ConnectionsSection apiBaseUrl={apiBaseUrl} suppressMcpHashOpen={suppressMcpHashOpen} />
        );
      default: {
        const _exhaustive: never = section;
        return _exhaustive;
      }
    }
  };

  return (
    <>
      <ReconfirmResume />
      <SettingsSectionHeader section={section} />
      {data ? renderSection() : <SettingsRowsSkeleton />}
    </>
  );
}
