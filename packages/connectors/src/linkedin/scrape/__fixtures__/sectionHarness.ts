/**
 * Helpers for section and orchestrator tests: a page that has every section, string edits that
 * break one part of it, and a runner that gives sections a fake clock for `pollUntil`.
 */

import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  createMemoryHost,
  type MemoryHost,
  type VoyagerRoute,
} from "#linkedin/scrape/__fixtures__/memoryHost.js";
import { createScrapeContext } from "#linkedin/scrape/context.js";
import type { ScrapeContext } from "#linkedin/scrape/contract.js";

const FIXTURE_DIR = resolve("src/linkedin/scrape/__fixtures__");

/** The handle that goes with `FULL_DOM_PAGE`. */
const HANDLE = "soraya-whitlock-2e7c40b9";

/** A synthetic page with topcard, About, Experience and Education, and no Voyager data. */
const FULL_DOM_PAGE: string = readFileSync(join(FIXTURE_DIR, "voyager-down.html"), "utf8");

interface GoldenFixture {
  expectedProfile: unknown;
  handle: string;
  html: string;
  routes: VoyagerRoute[];
}

/** Loads one of the golden fixtures (`full`, `sparse` or `voyager-down`). */
function loadFixture(name: string): GoldenFixture {
  const read = (file: string): string => readFileSync(join(FIXTURE_DIR, file), "utf8");
  const voyager = JSON.parse(read(`${name}.voyager.json`)) as {
    handle: string;
    routes: VoyagerRoute[];
  };
  const expected = JSON.parse(read(`${name}.expected.json`)) as { profile: unknown };
  return {
    expectedProfile: expected.profile,
    handle: voyager.handle,
    html: read(`${name}.html`),
    routes: voyager.routes,
  };
}

interface Harness {
  ctx: ScrapeContext;
  memory: MemoryHost;
}

/** Builds a context over an in-memory host. Every Voyager path answers 404 unless a route says otherwise. */
function createHarness(
  html: string,
  routes: VoyagerRoute[] = [],
  handle: string = HANDLE,
): Harness {
  const memory = createMemoryHost({ html, routes });
  return { ctx: createScrapeContext(memory.host, handle), memory };
}

/** The page without the part that starts at `marker`, up to and including the next `</section>`. */
function withoutSection(html: string, marker: string): string {
  const start = html.indexOf(marker);
  const end = html.indexOf("</section>", start) + "</section>".length;
  return html.slice(0, start) + html.slice(end);
}

export { createHarness, FULL_DOM_PAGE, HANDLE, loadFixture, withoutSection };
