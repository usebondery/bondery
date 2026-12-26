/**
 * Injectable LinkedIn bundle. The emitted file starts with the origin guard.
 * Without the Tauri API the entry stays inert.
 */

import { dispatchLinkedIn } from "#linkedin/bridge/dispatch.js";
import { createLiveLinkedInHost, type LiveWindow } from "#linkedin/scrape/transport/live.js";

if (location.origin !== "https://www.linkedin.com") {
  // Off LinkedIn the connector does nothing.
} else {
  installLinkedInBridge(window);
}

interface LinkedInBridgeWindow extends Window {
  __BONDERY_BRIDGE__?: {
    dispatch: (envelope: unknown) => Promise<unknown>;
  };
  __TAURI__?: {
    core?: {
      invoke?: (command: string, args?: { reply: string }) => Promise<unknown>;
    };
  };
}

function tauriInvoke(
  win: LinkedInBridgeWindow,
): ((command: string, args: { reply: string }) => Promise<unknown>) | null {
  const core = win.__TAURI__?.core;
  const invoke = core?.invoke;
  if (!core || typeof invoke !== "function") {
    return null;
  }
  return (command, args) => invoke.call(core, command, args);
}

function installLinkedInBridge(win: LiveWindow): void {
  const bridgeWindow = win as LinkedInBridgeWindow;
  const invoke = tauriInvoke(bridgeWindow);
  if (!invoke) {
    return;
  }
  const host = createLiveLinkedInHost(win, {
    isDebug: () => false,
    log: {
      debug: () => undefined,
      error: () => undefined,
      warn: () => undefined,
    },
  });
  bridgeWindow.__BONDERY_BRIDGE__ = {
    dispatch: async (envelope: unknown) => {
      const reply = await dispatchLinkedIn(host, envelope);
      try {
        // A string, because Rust limits the size of the reply before it parses it.
        await invoke("connector_reply", { reply: JSON.stringify(reply) });
      } catch (error) {
        // Never rethrow: an unhandled rejection reaches LinkedIn's own telemetry.
        host.log.warn("[linkedin][bridge] connector_reply failed", error);
      }
      return reply;
    },
  };
}
