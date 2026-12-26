/**
 * An in-memory LinkedIn host for connector tests. It records Voyager paths and document fetches.
 */

import { parseHTML } from "linkedom";
import type { LinkedInHost, VoyagerJsonResponse } from "#linkedin/scrape/transport/types.js";

interface ScriptedHostOptions {
  csrfToken?: string | null;
  currentHtml?: string;
  onGet?: (url: string) => Document | null;
  referrer?: string;
  respond?: (path: string) => VoyagerJsonResponse;
}

interface ScriptedHost {
  fetched: string[];
  host: LinkedInHost;
  paths: string[];
  scrolls: number[];
}

function createScriptedHost(options: ScriptedHostOptions = {}): ScriptedHost {
  const paths: string[] = [];
  const fetched: string[] = [];
  const scrolls: number[] = [];
  const csrfToken = options.csrfToken === undefined ? "ajax:synthetic" : options.csrfToken;
  const referrer = options.referrer ?? "https://www.linkedin.com/feed/";
  const { document } = parseHTML(
    options.currentHtml ?? "<html><body><h1>Wrong Page</h1></body></html>",
  );

  const host: LinkedInHost = {
    debug: false,
    doc: {
      current: () => document as unknown as Document,
      get: (url) => {
        fetched.push(url);
        return Promise.resolve(options.onGet?.(url) ?? null);
      },
    },
    log: { debug: () => undefined, error: () => undefined, warn: () => undefined },
    now: () => 0,
    scrollTo: (y) => {
      scrolls.push(y);
    },
    voyager: {
      getCsrfToken: () => csrfToken,
      getJson: (path) => {
        paths.push(path);
        return Promise.resolve(
          options.respond?.(path) ?? { authRedirect: false, body: null, status: 404 },
        );
      },
      getReferrer: () => referrer,
    },
  };

  return { fetched, host, paths, scrolls };
}

export type { ScriptedHost };
export { createScriptedHost };
