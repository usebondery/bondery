/**
 * Instagram Content Script Entry Point (WXT)
 *
 * Injects the "Add to Bondery" button on Instagram profiles.
 * Also injects the network interceptor script into the MAIN world.
 */

import {
  type InstagramProfileSnapshot,
  type NetworkMetaPayload,
  parseNetworkMetaPayload,
  readInstagramProfile,
} from "@bondery/connectors/instagram";
import { parseInstagramProfilePath, SOCIAL_PLATFORM_URL_DETAILS } from "@bondery/helpers";
import { detachPromise } from "@bondery/helpers/async";
import type ReactDOM from "react-dom/client";
import { browser } from "wxt/browser";
import type { ShadowRootContentScriptUi } from "wxt/utils/content-script-ui/shadow-root";
import { type ContentScriptContext, defineContentScript, injectScript } from "#imports";
import {
  INSTAGRAM_NETWORK_MESSAGE_SOURCE,
  INSTAGRAM_NETWORK_MESSAGE_TYPE,
} from "../../features/instagram/intercept/networkMessage";
import InstagramButton from "../../features/instagram/ui/InstagramButton";
import { extLog } from "../../lib/log";
import { renderInShadowRoot } from "../../lib/ui";

// ─── Network Interceptor Communication ───────────────────────────────────────

let hasInstalledInstagramNetworkResponseListener = false;
let lastInterceptedProfileMeta: NetworkMetaPayload | null = null;

function installInstagramNetworkResponseListener() {
  if (hasInstalledInstagramNetworkResponseListener) {
    return;
  }

  hasInstalledInstagramNetworkResponseListener = true;

  window.addEventListener("message", (event: MessageEvent) => {
    // Accept only the MAIN-world interceptor of this page: same window and same origin.
    if (event.source !== window || event.origin !== window.location.origin) {
      return;
    }

    const { data } = event;
    if (
      !data ||
      data.type !== INSTAGRAM_NETWORK_MESSAGE_TYPE ||
      data.source !== INSTAGRAM_NETWORK_MESSAGE_SOURCE
    ) {
      return;
    }

    const meta = parseNetworkMetaPayload(data.payload);
    if (!meta) {
      return;
    }

    lastInterceptedProfileMeta = meta;
    extLog.debug("[instagram][network-intercept] Parsed profile metadata", meta);
  });
}

// ─── Profile Scraping ────────────────────────────────────────────────────────

function getInstagramUsername(): string | null {
  return parseInstagramProfilePath(window.location.pathname);
}

/** The profile of the page's current URL, or `null` when the URL is not a profile. */
function getInstagramSnapshot(): InstagramProfileSnapshot | null {
  const username = getInstagramUsername();
  return username ? readInstagramProfile(document, username, lastInterceptedProfileMeta) : null;
}

// ─── Button Injection ────────────────────────────────────────────────────────

const BUTTON_HOST_TAG = "bondery-instagram";

let currentUi: ShadowRootContentScriptUi<ReactDOM.Root> | null = null;
/** The profile the mounted button belongs to. `null` while no button is mounted. */
let mountedUsername: string | null = null;
let isInjecting = false;

/**
 * Whether the page needs a (new) button. Instagram is a single-page app and can keep the old
 * button's host element in the DOM while the URL moves to another profile, so "a button exists"
 * is not enough: it must also belong to the profile on screen.
 */
function needsButton(username: string | null): username is string {
  return (
    username !== null && (!document.querySelector(BUTTON_HOST_TAG) || mountedUsername !== username)
  );
}

async function injectBonderyButton(ctx: ContentScriptContext) {
  if (isInjecting) {
    return;
  }

  const username = getInstagramUsername();

  if (!needsButton(username)) {
    return;
  }

  const targetSection = document.querySelector(".x14vqqas");

  if (!targetSection) {
    return;
  }

  removeMountedButton();

  isInjecting = true;
  await mountInstagramButton(ctx, targetSection, username);
}

/** Removes the button of the previous profile, including a host element WXT no longer tracks. */
function removeMountedButton() {
  currentUi?.remove();
  currentUi = null;
  mountedUsername = null;
  for (const host of document.querySelectorAll(BUTTON_HOST_TAG)) {
    host.remove();
  }
}

async function mountInstagramButton(
  ctx: ContentScriptContext,
  targetSection: Element,
  username: string,
): Promise<void> {
  try {
    const ui = await renderInShadowRoot(ctx, {
      anchor: targetSection,
      append: "last",
      name: BUTTON_HOST_TAG,
      position: "inline",
      render: () => <InstagramButton getSnapshot={getInstagramSnapshot} />,
    });
    currentUi = ui;
    mountedUsername = username;
    extLog.debug("Bondery Extension: Button injected successfully");
  } catch (error) {
    extLog.error("Bondery Extension: Button injection failed", error);
  } finally {
    isInjecting = false;
  }
}

function setupObserver(ctx: ContentScriptContext) {
  const observer = new MutationObserver(() => {
    if (!ctx.isValid) {
      observer.disconnect();
      return;
    }
    const username = getInstagramUsername();
    if (!username) {
      // Left the profile page: a button that stays would save a profile that is no longer shown.
      if (mountedUsername) {
        removeMountedButton();
      }
      return;
    }
    if (needsButton(username)) {
      detachPromise(injectBonderyButton(ctx));
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });

  return observer;
}

export default defineContentScript({
  cssInjectionMode: "ui",

  async main(ctx) {
    // Safety check: only run on Instagram
    if (!window.location.hostname.includes(SOCIAL_PLATFORM_URL_DETAILS.instagram.domain)) {
      return;
    }

    extLog.debug("Bondery Extension: Initializing Instagram integration");

    // Inject the network interceptor script into MAIN world immediately
    // This needs to happen at document_start to intercept all network requests
    try {
      await injectScript("/instagram-interceptor.js", {
        keepInDom: true,
      });
      extLog.debug("Bondery Extension: Network interceptor injected");
    } catch (error) {
      extLog.error("Bondery Extension: Failed to inject network interceptor:", error);
    }

    // Install network response listener for intercepted data
    installInstagramNetworkResponseListener();

    // Wait for DOM to be ready before injecting UI
    if (document.readyState === "loading") {
      await new Promise<void>((resolve) => {
        document.addEventListener("DOMContentLoaded", () => resolve());
      });
    }

    // Initial injection attempt
    detachPromise(injectBonderyButton(ctx));

    // Setup observer for SPA navigation
    setupObserver(ctx);

    // Retry injection after delay
    ctx.setTimeout(() => {
      detachPromise(injectBonderyButton(ctx));
    }, 2000);

    // Listen for URL changes (SPA navigation)
    let lastUrl = window.location.href;
    ctx.setInterval(() => {
      if (window.location.href !== lastUrl) {
        lastUrl = window.location.href;
        ctx.setTimeout(() => {
          detachPromise(injectBonderyButton(ctx));
        }, 1000);
      }
    }, 500);

    // Listen for profile scrape requests from background
    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === "GET_SCRAPED_PROFILE") {
        sendResponse(getInstagramSnapshot());
      }
    });
  },
  matches: ["https://www.instagram.com/*", "https://instagram.com/*"],
  runAt: "document_start",
});
