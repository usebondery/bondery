"use client";

import { useEffect } from "react";
import { CONFIRM_ACTION_PARAM } from "@/lib/auth/reconfirm";
import { useSettingsQuery } from "@/lib/query/hooks/useSettings";
import { openMcpModal } from "../components/modals/openMcpModal";
import { SETTINGS_CONNECTIONS_SECTION_ID } from "../settingsSectionIds";

const AI_ASSISTANTS_HASH = "#ai-assistants";

/** Survives a Strict Mode remount so the hash opens one modal. A real leave clears it. */
let openedMcpHashKey: string | undefined;
let openedMcpHashResetTimer: number | undefined;

function mcpHashLocationKey(): string {
  return `${window.location.pathname}${window.location.search}${window.location.hash}`;
}

/** Opens the MCP modal when the page loads with `#ai-assistants`. */
export function useMcpHashOpen({
  apiBaseUrl,
  suppressMcpHashOpen,
}: {
  apiBaseUrl: string;
  suppressMcpHashOpen: boolean;
}) {
  const { data: settingsResult } = useSettingsQuery();
  const settings = settingsResult?.data;

  useEffect(() => {
    if (openedMcpHashResetTimer !== undefined) {
      window.clearTimeout(openedMcpHashResetTimer);
      openedMcpHashResetTimer = undefined;
    }
    return () => {
      openedMcpHashResetTimer = window.setTimeout(() => {
        openedMcpHashKey = undefined;
        openedMcpHashResetTimer = undefined;
      }, 0);
    };
  }, []);

  useEffect(() => {
    if (!settings) {
      return;
    }
    if (window.location.hash !== AI_ASSISTANTS_HASH) {
      return;
    }

    const locationKey = mcpHashLocationKey();
    if (openedMcpHashKey === locationKey) {
      return;
    }

    const action = new URLSearchParams(window.location.search).get(CONFIRM_ACTION_PARAM);
    openedMcpHashKey = locationKey;
    if (suppressMcpHashOpen || action === "revoke_mcp_consent") {
      return;
    }

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelector(`#${SETTINGS_CONNECTIONS_SECTION_ID}`)?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start",
    });
    openMcpModal({ apiBaseUrl });
  }, [apiBaseUrl, settings, suppressMcpHashOpen]);
}
