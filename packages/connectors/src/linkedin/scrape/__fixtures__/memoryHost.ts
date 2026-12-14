/**
 * An in-memory LinkedIn host for tests. It serves a synthetic HTML page and synthetic Voyager
 * JSON, and records every Voyager path the scraper asks for, in request order.
 */

import { mock } from "node:test";
import { parseHTML } from "linkedom";
import type { LinkedInHost, VoyagerJsonResponse } from "#linkedin/scrape/transport/types.js";

function routeMatches(route: VoyagerRoute, path: string): boolean {
  const needles = Array.isArray(route.match) ? route.match : [route.match];
  return needles.every((needle) => path.includes(needle));
}

/** One canned Voyager answer. The first route whose `match` strings all occur in the path wins. */
export interface VoyagerRoute {
  /** Answer as a redirect to a login wall. The body is `null`, as in the live transport. */
  authRedirect?: boolean;
  body?: unknown;
  match: string | string[];
  status?: number;
}

export interface MemoryHost {
  host: LinkedInHost;
  /** Every Voyager path requested, in request order. */
  requests: string[];
  /** Every `scrollTo` position requested, in order. */
  scrolls: number[];
}

export interface MemoryHostOptions {
  /** `null` simulates a signed-out session. */
  csrfToken?: string | null;
  debug?: boolean;
  html: string;
  /** The host clock. Defaults to a fixed `0`. */
  now?: () => number;
  routes: VoyagerRoute[];
}

export function createMemoryHost(options: MemoryHostOptions): MemoryHost {
  const { document } = parseHTML(options.html);
  const requests: string[] = [];
  const scrolls: number[] = [];
  const csrfToken = options.csrfToken === undefined ? "ajax:synthetic-csrf" : options.csrfToken;

  const host: LinkedInHost = {
    debug: options.debug ?? false,
    doc: {
      current: () => document as unknown as Document,
      get: () => Promise.resolve(null),
    },
    log: { debug: () => undefined, error: () => undefined, warn: () => undefined },
    now: options.now ?? (() => 0),
    scrollTo: (y) => {
      scrolls.push(y);
    },
    voyager: {
      getCsrfToken: () => csrfToken,
      getJson: (path): Promise<VoyagerJsonResponse> => {
        requests.push(path);
        const route = options.routes.find((candidate) => routeMatches(candidate, path));
        const status = route?.status ?? (route ? 200 : 404);
        const ok = status >= 200 && status < 300;
        const authRedirect = route?.authRedirect ?? false;
        return Promise.resolve({
          authRedirect,
          body: ok && !authRedirect ? (route?.body ?? null) : null,
          status,
        });
      },
      getReferrer: () => "https://www.linkedin.com/in/synthetic/",
    },
  };

  return { host, requests, scrolls };
}

/**
 * Runs `work` while the poll timers in `pollUntil` run on a fake clock, so a profile with no
 * About text does not wait the real 5 seconds. Timers are restored afterwards.
 */
export async function withFakeTimers<T>(work: () => Promise<T>): Promise<T> {
  mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  try {
    let settled = false;
    const isSettled = (): boolean => settled;
    const running = work().finally(() => {
      settled = true;
    });
    while (!isSettled()) {
      await new Promise<void>((resolve) => {
        setImmediate(resolve);
      });
      mock.timers.tick(250);
    }
    return await running;
  } finally {
    mock.timers.reset();
  }
}
