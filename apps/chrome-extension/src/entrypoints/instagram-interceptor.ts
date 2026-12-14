/**
 * Instagram GraphQL network interceptor (MAIN world).
 * The connector package patches the page's network calls. This entrypoint decides how the meta
 * reaches the content script: by `window.postMessage`.
 */
import { installInstagramNetworkInterceptor } from "@bondery/connectors/instagram";
import { defineUnlistedScript } from "#imports";
import { postProfileMeta } from "../features/instagram/intercept/networkMessage";
import { extLog } from "../lib/log";

export default defineUnlistedScript(() => {
  installInstagramNetworkInterceptor(window, (meta) => postProfileMeta(window, meta), extLog);
});
