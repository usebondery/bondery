import { extLog } from "../../../lib/log";
import { firstNonEmpty, nonEmpty } from "../../../lib/text";

/**
 * Instagram GraphQL network interceptor (MAIN world).
 * Communicates with the content script via window.postMessage.
 */
const INSTAGRAM_NETWORK_MESSAGE_TYPE = "BONDERY_IG_NETWORK_META";
const INSTAGRAM_NETWORK_MESSAGE_SOURCE = "bondery-instagram-network-interceptor";

const TARGET_FRIENDLY_NAME = "PolarisProfilePageContentQuery";

interface NetworkMetaPayload {
  addressStreet: string;
  category: string;
  cityName: string;
  description: string;
  displayName: string;
  photoUrl: string;
  username: string;
  zip: string;
}

// biome-ignore lint/style/noRestrictedGlobals: this module patches the page's own XMLHttpRequest to observe Instagram's requests; fetch cannot intercept them.
interface InterceptableXhr extends XMLHttpRequest {
  __bonderyRequestHeaders?: Record<string, string>;
  __bonderyRequestMethod?: string;
  __bonderyRequestUrl?: string;
}

/** This script runs in the page and must stay small, so it checks values without a schema. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function textOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function emitProfileMeta(meta: NetworkMetaPayload | null): void {
  if (!meta?.username) {
    return;
  }

  window.postMessage(
    {
      payload: meta,
      source: INSTAGRAM_NETWORK_MESSAGE_SOURCE,
      type: INSTAGRAM_NETWORK_MESSAGE_TYPE,
    },
    window.location.origin,
  );
}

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

function extractProfileMetaFromResponse(jsonString: string): NetworkMetaPayload | null {
  try {
    const data: unknown = JSON.parse(jsonString);

    const findUser = (obj: unknown): Record<string, unknown> | null => {
      if (!isRecord(obj)) {
        return null;
      }

      const record = obj;

      if (
        textOf(record["username"]) &&
        (record["full_name"] !== undefined ||
          record["biography"] !== undefined ||
          record["profile_pic_url"] !== undefined)
      ) {
        return record;
      }

      for (const key of Object.keys(record)) {
        const found = findUser(record[key]);
        if (found) {
          return found;
        }
      }

      return null;
    };

    const user = findUser(data);
    const username = textOf(user?.["username"]);
    if (!(user && username)) {
      return null;
    }

    const hdPhoto = user["hd_profile_pic_url_info"];
    return {
      addressStreet: textOf(user["address_street"]),
      category: textOf(user["category"]),
      cityName: textOf(user["city_name"]),
      description: textOf(user["biography"]),
      displayName: firstNonEmpty(textOf(user["full_name"])) ?? username,
      photoUrl:
        firstNonEmpty(
          isRecord(hdPhoto) ? textOf(hdPhoto["url"]) : undefined,
          textOf(user["profile_pic_url"]),
        ) ?? "",
      username,
      zip: textOf(user["zip"]),
    };
  } catch {
    return null;
  }
}

function isTargetRequest(
  url: string,
  _method: string,
  headers: Record<string, string> | undefined,
): boolean {
  if (!url.includes("/graphql/query")) {
    return false;
  }

  const friendlyName = headers?.["x-fb-friendly-name"] ?? "";
  if (friendlyName === TARGET_FRIENDLY_NAME) {
    return true;
  }

  try {
    const urlObj = new URL(url);
    const docId = urlObj.searchParams.get("doc_id");
    const variables = urlObj.searchParams.get("variables");

    if (docId && variables) {
      try {
        const vars: unknown = JSON.parse(variables);
        if (isRecord(vars) && (vars["username"] || vars["user_id"])) {
          return true;
        }
      } catch {
        // ignore parse error
      }
    }

    if (urlObj.searchParams.get("query_hash")) {
      return true;
    }
  } catch {
    // ignore URL parse error
  }

  return false;
}

function installInstagramNetworkInterceptor(): void {
  const OriginalXHR = window.XMLHttpRequest;

  // biome-ignore lint/correctness/noComponentHookFactories: constructor that replaces window.XMLHttpRequest, not a React component
  function PatchedXHR(this: InterceptableXhr) {
    const xhr = new OriginalXHR() as InterceptableXhr;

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
      const headers = xhr.__bonderyRequestHeaders;

      if (!isTargetRequest(url, method, headers)) {
        return;
      }

      try {
        const meta = extractProfileMetaFromResponse(xhr.responseText);
        if (meta) {
          extLog.debug("[instagram][xhr-intercept] Extracted profile meta:", meta.username);
          emitProfileMeta(meta);
        }
      } catch {
        // ignore processing errors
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
        // ignore
      }
    }
  }

  // `PatchedXHR` has the prototype and the statics of the original, so page code sees no difference.
  Reflect.set(window, "XMLHttpRequest", PatchedXHR);

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const method = getRequestMethod(input, init);
    const url = getRequestUrl(input);
    const headers: Record<string, string> = {};

    const initHeaders = init?.headers;
    if (initHeaders) {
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
    }

    const response = await originalFetch(input, init);

    if (isTargetRequest(url, method, headers)) {
      try {
        const clonedResponse = response.clone();
        const text = await clonedResponse.text();
        const meta = extractProfileMetaFromResponse(text);
        if (meta) {
          extLog.debug("[instagram][fetch-intercept] Extracted profile meta:", meta.username);
          emitProfileMeta(meta);
        }
      } catch {
        // ignore processing errors
      }
    }

    return response;
  };

  extLog.debug("[instagram] Network interceptor initialized");
}

export type { NetworkMetaPayload };
export {
  INSTAGRAM_NETWORK_MESSAGE_SOURCE,
  INSTAGRAM_NETWORK_MESSAGE_TYPE,
  installInstagramNetworkInterceptor,
};
