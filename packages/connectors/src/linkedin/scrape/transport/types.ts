/**
 * What a host gives the LinkedIn connector. The connector reaches the network, the page and the
 * clock only through these types, so one implementation serves the extension, the desktop webview
 * and in-memory tests.
 */

import type { LogSink } from "#shared/log.js";

/** One settled Voyager response. The transport records it, so no caller parses status codes. */
export interface VoyagerJsonResponse {
  /** True when the response URL is a `/checkpoint` or `authwall` redirect. The body is `null`. */
  authRedirect: boolean;
  /** Parsed JSON. `null` when the status is not 2xx or the request was redirected to a login wall. */
  body: unknown;
  /** HTTP status of the final response. */
  status: number;
}

export interface VoyagerTransport {
  /** The Voyager `csrf-token` value (the `JSESSIONID` cookie), or `null` when signed out. */
  getCsrfToken: () => string | null;
  /**
   * GETs a Voyager path (starting with `/voyager/api/`) with the page session.
   * Resolves for any HTTP status. Rejects on a network failure, a timeout or a body that is not JSON.
   */
  getJson: (path: string, init?: { timeoutMs?: number }) => Promise<VoyagerJsonResponse>;
  getReferrer: () => string;
}

export interface DocumentProvider {
  /** The live document of the page the connector runs in. */
  current: () => Document;
  /** Fetches a LinkedIn page and parses it. `null` for a non-2xx status or a login-wall redirect. */
  get: (url: string) => Promise<Document | null>;
}

export interface LinkedInHost {
  /** Prints the Voyager response dump. Read once per scrape. */
  readonly debug: boolean;
  doc: DocumentProvider;
  log: LogSink;
  now: () => number;
  /**
   * Scrolls the page to an absolute vertical position, to wake LinkedIn's lazy loading.
   * Hosts without a visible page omit it.
   */
  scrollTo?: (y: number) => void;
  voyager: VoyagerTransport;
}
