import { createLiveLinkedInHost, type LinkedInHost } from "@bondery/connectors/linkedin";
import { extLog, isExtDebugBuild } from "../../lib/log";

const VOYAGER_DUMP_KEY = "bondery:voyager-dump";

/** Voyager dump needs a debug build plus `localStorage["bondery:voyager-dump"] === "1"` on the tab. */
function isVoyagerDumpEnabled(): boolean {
  if (!isExtDebugBuild) {
    return false;
  }
  try {
    return localStorage.getItem(VOYAGER_DUMP_KEY) === "1";
  } catch {
    return false;
  }
}

let host: LinkedInHost | null = null;

/**
 * The LinkedIn host for this content-script instance. It wraps the page the script runs in, so
 * one host serves every scrape until the page unloads.
 */
function getLinkedInHost(): LinkedInHost {
  host ??= createLiveLinkedInHost(window, { isDebug: isVoyagerDumpEnabled, log: extLog });
  return host;
}

export { getLinkedInHost };
