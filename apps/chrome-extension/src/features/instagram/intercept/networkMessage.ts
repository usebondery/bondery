import type { NetworkMetaPayload } from "@bondery/connectors/instagram";

/**
 * The `window.postMessage` envelope that carries intercepted profile meta from the MAIN-world
 * interceptor to the content script. The connector package does not know it: it is this
 * extension's transport.
 */
const INSTAGRAM_NETWORK_MESSAGE_TYPE = "BONDERY_IG_NETWORK_META";
const INSTAGRAM_NETWORK_MESSAGE_SOURCE = "bondery-instagram-network-interceptor";

/**
 * Posts the meta to the content script of the same page. The target origin is the page's own
 * origin, so no other origin (an embedded frame, an opener) can receive profile data.
 */
function postProfileMeta(win: Window, meta: NetworkMetaPayload): void {
  win.postMessage(
    {
      payload: meta,
      source: INSTAGRAM_NETWORK_MESSAGE_SOURCE,
      type: INSTAGRAM_NETWORK_MESSAGE_TYPE,
    },
    win.location.origin,
  );
}

export { INSTAGRAM_NETWORK_MESSAGE_SOURCE, INSTAGRAM_NETWORK_MESSAGE_TYPE, postProfileMeta };
