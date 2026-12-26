import {
  extractProfileMetaFromResponse,
  isTargetRequest,
  type NetworkMetaPayload,
} from "#instagram/profile/networkMeta.js";
import type { LogSink } from "#shared/log.js";
import { nonEmpty } from "#shared/text.js";

/** The parts of `Window` the interceptor patches. A fake object with these serves tests. */
interface InterceptableWindow {
  fetch: typeof fetch;
  XMLHttpRequest: typeof XMLHttpRequest;
}

interface InterceptedXhr extends XMLHttpRequest {
  __bonderyRequestHeaders?: Record<string, string>;
  __bonderyRequestMethod?: string;
  __bonderyRequestUrl?: string;
}

/** Marks a window that already carries the patch, so a second install does nothing. */
const INSTALLED = Symbol.for("bondery.instagram.networkInterceptor");

type GuardedWindow = InterceptableWindow & { [INSTALLED]?: true };

function getRequestMethod(input: RequestInfo | URL, init?: RequestInit): string {
  const initMethod = init?.method;
  if (initMethod) {
    return initMethod.toUpperCase();
  }

  if (typeof input !== "string" && "method" in input && input.method) {
    return String(input.method).toUpperCase();
  }

  return "GET";
}

function getRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") {
    return input;
  }

  if (input instanceof URL) {
    return input.href;
  }

  if ("url" in input && input.url) {
    return input.url;
  }

  return "";
}

/** Lower-cases the names of the headers a `fetch` call carries, whatever shape `init` gives them. */
function collectFetchHeaders(init?: RequestInit): Record<string, string> {
  const headers: Record<string, string> = {};
  const initHeaders = init?.headers;
  if (!initHeaders) {
    return headers;
  }

  if (typeof Headers !== "undefined" && initHeaders instanceof Headers) {
    initHeaders.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
  } else if (Array.isArray(initHeaders)) {
    for (const [key, value] of initHeaders) {
      headers[key.toLowerCase()] = value;
    }
  } else if (typeof initHeaders === "object") {
    for (const [key, value] of Object.entries(initHeaders)) {
      headers[key.toLowerCase()] = String(value);
    }
  }

  return headers;
}

/** Reads the profile meta out of a response body and hands it to `onMeta`. */
function deliverMeta(
  body: string,
  channel: string,
  onMeta: (meta: NetworkMetaPayload) => void,
  log: LogSink,
): void {
  const meta = extractProfileMetaFromResponse(body);
  if (meta) {
    log.debug(`[instagram][${channel}-intercept] Extracted profile meta:`, meta.username);
    onMeta(meta);
  }
}

function patchXhr(
  win: InterceptableWindow,
  onMeta: (meta: NetworkMetaPayload) => void,
  log: LogSink,
): void {
  const OriginalXHR = win.XMLHttpRequest;

  // biome-ignore lint/correctness/noComponentHookFactories: constructor that replaces XMLHttpRequest, not a React component
  function PatchedXHR(this: InterceptedXhr) {
    const xhr = new OriginalXHR() as InterceptedXhr;

    xhr.__bonderyRequestHeaders = {};

    const originalOpen = xhr.open.bind(xhr) as (
      method: string,
      url: string | URL,
      async?: boolean,
      username?: string | null,
      password?: string | null,
    ) => void;
    xhr.open = (
      method: string,
      url: string | URL,
      isAsync = true,
      username?: string | null,
      password?: string | null,
    ) => {
      xhr.__bonderyRequestMethod = method.toUpperCase();
      xhr.__bonderyRequestUrl = typeof url === "string" ? url : url.toString();
      return originalOpen(method, url, Boolean(isAsync), username, password);
    };

    const originalSetRequestHeader = xhr.setRequestHeader.bind(xhr);
    xhr.setRequestHeader = (name: string, value: string) => {
      if (xhr.__bonderyRequestHeaders) {
        xhr.__bonderyRequestHeaders[name.toLowerCase()] = value;
      }
      return originalSetRequestHeader(name, value);
    };

    xhr.addEventListener("load", () => {
      const url = xhr.__bonderyRequestUrl ?? "";
      const method = nonEmpty(xhr.__bonderyRequestMethod) ?? "GET";

      if (!isTargetRequest(url, method, xhr.__bonderyRequestHeaders)) {
        return;
      }

      try {
        deliverMeta(xhr.responseText, "xhr", onMeta, log);
      } catch (error) {
        log.debug("[instagram][xhr-intercept] Could not process the response", error);
      }
    });

    return xhr;
  }

  Object.setPrototypeOf(PatchedXHR, OriginalXHR);
  Object.setPrototypeOf(PatchedXHR.prototype, OriginalXHR.prototype);

  for (const key of Object.getOwnPropertyNames(OriginalXHR)) {
    if (key !== "prototype" && key !== "length" && key !== "name") {
      try {
        const descriptor = Object.getOwnPropertyDescriptor(OriginalXHR, key);
        if (descriptor) {
          Object.defineProperty(PatchedXHR, key, descriptor);
        }
      } catch {
        // A static property that cannot be copied is not needed to intercept requests.
      }
    }
  }

  win.XMLHttpRequest = PatchedXHR as unknown as typeof XMLHttpRequest;
}

function patchFetch(
  win: InterceptableWindow,
  onMeta: (meta: NetworkMetaPayload) => void,
  log: LogSink,
): void {
  const originalFetch = win.fetch.bind(win);

  win.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const method = getRequestMethod(input, init);
    const url = getRequestUrl(input);
    const headers = collectFetchHeaders(init);

    const response = await originalFetch(input, init);

    if (isTargetRequest(url, method, headers)) {
      try {
        const text = await response.clone().text();
        deliverMeta(text, "fetch", onMeta, log);
      } catch (error) {
        log.debug("[instagram][fetch-intercept] Could not process the response", error);
      }
    }

    return response;
  };
}

/**
 * Patches `fetch` and `XMLHttpRequest` on `win` so `onMeta` receives each profile query response.
 * It must run in the page's own (MAIN) world; a content script's isolated world does not see the
 * page's requests. Installing twice on the same window patches it once.
 *
 * @param win The window to patch.
 * @param onMeta Called with the profile meta of each matching response. The host decides how to
 *   carry it onward.
 * @param log Where the interceptor writes diagnostics.
 */
function installInstagramNetworkInterceptor(
  win: InterceptableWindow,
  onMeta: (meta: NetworkMetaPayload) => void,
  log: LogSink,
): void {
  const guarded = win as GuardedWindow;
  if (guarded[INSTALLED]) {
    return;
  }
  guarded[INSTALLED] = true;

  patchXhr(win, onMeta, log);
  patchFetch(win, onMeta, log);

  log.debug("[instagram] Network interceptor initialized");
}

export type { InterceptableWindow };
export { installInstagramNetworkInterceptor };
