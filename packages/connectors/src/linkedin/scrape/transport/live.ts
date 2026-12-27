/**
 * The live LinkedIn host: a document on linkedin.com that has the member's session.
 * The extension content script and the desktop webview both use it.
 *
 * This is the only file in the package that touches `window`, `document` or `location`, and it
 * reaches them only through the `win` argument.
 */

import type {
  DocumentProvider,
  LinkedInHost,
  VoyagerJsonResponse,
  VoyagerTransport,
} from "#linkedin/scrape/transport/types.js";
import type { LogSink } from "#shared/log.js";

const JSESSIONID_COOKIE_RE = /JSESSIONID="?(?<token>[^";]+)"?/u;
const AUTH_WALL_URL_RE = /\/checkpoint\b|authwall/iu;
const DEFAULT_VOYAGER_TIMEOUT_MS = 8000;
const DOCUMENT_TIMEOUT_MS = 15_000;

function isAuthRedirect(response: Response): boolean {
  return response.redirected && AUTH_WALL_URL_RE.test(response.url);
}

function createVoyagerTransport(win: LiveWindow, log: LogSink): VoyagerTransport {
  const getCsrfToken = (): string | null =>
    win.document.cookie.match(JSESSIONID_COOKIE_RE)?.groups?.["token"] ?? null;

  return {
    getCsrfToken,
    getJson: async (path, init): Promise<VoyagerJsonResponse> => {
      const csrfToken = getCsrfToken();
      if (!csrfToken) {
        throw new Error("No JSESSIONID cookie, so the Voyager API cannot be called.");
      }
      const controller = new AbortController();
      const timeoutId = win.setTimeout(
        () => controller.abort(),
        init?.timeoutMs ?? DEFAULT_VOYAGER_TIMEOUT_MS,
      );
      try {
        // An isolated-world fetch has the extension origin. `same-origin` would omit the LinkedIn
        // cookies, so `include` sends them (the host_permissions allow it).
        const response = await win.fetch(`https://www.linkedin.com${path}`, {
          credentials: "include",
          headers: {
            accept: "application/vnd.linkedin.normalized+json+2.1",
            "csrf-token": csrfToken,
            "x-restli-protocol-version": "2.0.0",
          },
          referrer: win.location.href,
          signal: controller.signal,
        });
        const authRedirect = isAuthRedirect(response);
        if (authRedirect) {
          log.warn(`[linkedin][transport] Voyager redirected to a login wall for ${path}`);
        }
        const body = response.ok && !authRedirect ? ((await response.json()) as unknown) : null;
        return { authRedirect, body, status: response.status };
      } finally {
        win.clearTimeout(timeoutId);
      }
    },
    getReferrer: () => win.location.href,
  };
}

function createDocumentProvider(win: LiveWindow): DocumentProvider {
  return {
    current: () => win.document,
    get: async (url) => {
      const controller = new AbortController();
      const timeoutId = win.setTimeout(() => controller.abort(), DOCUMENT_TIMEOUT_MS);
      try {
        const response = await win.fetch(url, {
          credentials: "include",
          signal: controller.signal,
        });
        if (!response.ok || isAuthRedirect(response)) {
          return null;
        }
        return new win.DOMParser().parseFromString(await response.text(), "text/html");
      } finally {
        win.clearTimeout(timeoutId);
      }
    },
  };
}

/** The type of the global `window` in a browser. */
export type LiveWindow = Window & typeof globalThis;

export interface LiveHostOptions {
  /** Called at each read of `host.debug`, so a host can flip the dump without a reload. */
  isDebug: () => boolean;
  log: LogSink;
}

/** Creates the host for the document `win` shows. Create it once per document. */
export function createLiveLinkedInHost(win: LiveWindow, options: LiveHostOptions): LinkedInHost {
  return {
    get debug(): boolean {
      return options.isDebug();
    },
    doc: createDocumentProvider(win),
    log: options.log,
    now: () => Date.now(),
    scrollTo: (y) => {
      win.scrollTo(0, y);
    },
    voyager: createVoyagerTransport(win, options.log),
  };
}
