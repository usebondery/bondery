// biome-ignore-all lint/suspicious/noConsole: temporary Voyager dump for the DOM-scrape trial

/**
 * Temporary Voyager response dump. Delete this file when the trial ends.
 *
 * One dump object belongs to one scrape, so no state outlives it. The host decides whether the
 * dump is on (the extension requires a dev build and
 * `localStorage["bondery:voyager-dump"] === "1"` on the LinkedIn tab).
 * Look at that tab's console and filter `[bondery][voyager]`.
 */

interface VoyagerCoverageRow {
  dom: string;
  field: string;
  kept: string;
  voyager: string;
}

function pathnameOf(path: string): string {
  return path.split("?")[0] ?? path;
}

function isLogoPath(path: string): boolean {
  const pathname = pathnameOf(path);
  return (
    pathname === "/voyager/api/identity/dash/companies" ||
    pathname.startsWith("/voyager/api/organization/companies/")
  );
}

function labelForPath(path: string): string {
  const pathname = pathnameOf(path);
  if (!pathname.includes("/graphql")) {
    return pathname;
  }
  const queryId = new URLSearchParams(path.split("?")[1] ?? "").get("queryId");
  return queryId ? `graphql ${queryId}` : "graphql";
}

interface VoyagerDumpBody {
  included?: unknown;
}

function includedCount(body: VoyagerDumpBody | null | undefined): number {
  return Array.isArray(body?.included) ? body.included.length : 0;
}

interface VoyagerExchange {
  body?: VoyagerDumpBody | null;
  error?: unknown;
  path: string;
  status: number | "error" | "no-jsession";
}

interface VoyagerDump {
  begin: (handle: string) => void;
  enabled: boolean;
  finish: (handle: string, rows: VoyagerCoverageRow[]) => void;
  logExchange: (details: VoyagerExchange) => void;
}

function logExchange(details: VoyagerExchange): void {
  const label = labelForPath(details.path);
  if (isLogoPath(details.path)) {
    console.log(`[bondery][voyager] logo ${details.status} ${label}`);
    return;
  }

  const included = includedCount(details.body);
  console.groupCollapsed(`[bondery][voyager] ${details.status} ${label} included=${included}`);
  if (details.body) {
    console.log(details.body);
  }
  if (details.error !== undefined) {
    console.log(details.error);
  }
  console.groupEnd();
}

/** Prints nothing. Used when the host did not turn the dump on. */
const DISABLED_DUMP: VoyagerDump = {
  begin: () => undefined,
  enabled: false,
  finish: () => undefined,
  logExchange: () => undefined,
};

/** Creates the dump for one scrape. `enabled: false` returns a dump that prints nothing. */
function createVoyagerDump(enabled: boolean): VoyagerDump {
  if (!enabled) {
    return DISABLED_DUMP;
  }
  let owner: string | null = null;
  return {
    begin: (handle) => {
      if (owner) {
        return;
      }
      owner = handle;
      console.groupCollapsed(`[bondery][voyager] ${handle}`);
    },
    enabled: true,
    finish: (handle, rows) => {
      if (owner !== handle) {
        return;
      }
      console.log(
        "[bondery][voyager] The voyager column is the fetch helper result. That helper uses embedded page JSON when the HTTP body has no rows. HTTP bodies are the groups above this table.",
      );
      console.log(`[bondery][voyager] ${handle} coverage`);
      console.table(rows);
      console.groupEnd();
      owner = null;
    },
    logExchange,
  };
}

export type { VoyagerCoverageRow, VoyagerDump, VoyagerExchange };
export { createVoyagerDump };
