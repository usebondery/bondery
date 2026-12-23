/**
 * Golden tests for `scrapeLinkedInProfile`. A synthetic page and synthetic Voyager answers go in;
 * the multiset of Voyager paths and the full merged profile come out.
 *
 * Sections run two at a time, so independent requests start in no fixed order. The test compares
 * the sorted list of paths, which keeps the count of each request. It checks order only where one
 * request needs the result of another (`DEPENDENT_ORDER`).
 *
 * These files record what the scraper does. A refactor that keeps behaviour keeps them green.
 * When one fails, fix the code. Change a `.expected.json` only when the behaviour change is the
 * goal, and say so in the commit.
 *
 * The request plan (T4) sends one `dash/profiles` request, and follow-ups only for what it left
 * out: `full` needs 1 request, `sparse` 2 (the second is `graphql`, because the profile has no
 * bio and no location), and `voyager-down` 3 (`dash/profiles`, `graphql`, `profilePositions`).
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import {
  createMemoryHost,
  type VoyagerRoute,
  withFakeTimers,
} from "#linkedin/scrape/__fixtures__/memoryHost.js";
import { scrapeLinkedInProfile } from "#linkedin/scrape/scrapeProfile.js";

interface VoyagerFixture {
  handle: string;
  routes: VoyagerRoute[];
}

interface GoldenExpectation {
  profile: unknown;
  requests: string[];
}

/** The only endpoints the plan uses. Education is inlined in `dash/profiles`, so it has none. */
const PLANNED_REQUEST_RE =
  /\/voyager\/api\/(?:identity\/dash\/(?:profiles|profilePositions|companies)\?|graphql\?|organization\/companies\/)/u;
const DASH_PROFILE_RE = /identity\/dash\/profiles\?/u;
const FOLLOW_UP_RE = /\/graphql|profilePositions|\/companies/u;
const POSITIONS_RE = /profilePositions/u;
const LOGO_OR_NAME_LOOKUP_RE = /\/companies/u;

/** A request that needs the answer to an earlier request. `before` must come first. */
interface OrderRule {
  after: (path: string) => boolean;
  before: (path: string) => boolean;
  reason: string;
}

const DEPENDENT_ORDER: OrderRule[] = [
  {
    after: (path) => FOLLOW_UP_RE.test(path),
    before: (path) => DASH_PROFILE_RE.test(path),
    reason: "every follow-up depends on what the dash/profiles response left out",
  },
  {
    after: (path) => LOGO_OR_NAME_LOOKUP_RE.test(path) && !path.includes("/organization/"),
    before: (path) => POSITIONS_RE.test(path),
    reason: "a logo lookup needs an entry from the position list",
  },
  {
    after: (path) => path.includes("/organization/companies/"),
    before: (path) => path.includes("/identity/dash/companies?q=entityUrn"),
    reason: "the organization request is the fallback for a failed entity lookup",
  },
];

/** Relative to the package root, which is the working directory of `pnpm run test`. */
const FIXTURE_DIR = resolve("src/linkedin/scrape/__fixtures__");

function readFixture(name: string): string {
  return readFileSync(join(FIXTURE_DIR, name), "utf8");
}

async function scrapeFixture(name: string) {
  const voyager = JSON.parse(readFixture(`${name}.voyager.json`)) as VoyagerFixture;
  const expected = JSON.parse(readFixture(`${name}.expected.json`)) as GoldenExpectation;
  const memory = createMemoryHost({ html: readFixture(`${name}.html`), routes: voyager.routes });
  const profile = await withFakeTimers(() => scrapeLinkedInProfile(memory.host, voyager.handle));
  return { expected, memory, profile };
}

function compareText(a: string, b: string): -1 | 0 | 1 {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

function assertSameRequests(actual: string[], expected: string[]): void {
  assert.ok(
    actual.every((path) => PLANNED_REQUEST_RE.test(path)),
    `every request is one the plan names. Sent: ${actual.join(" ")}`,
  );
  assert.deepEqual([...actual].sort(compareText), [...expected].sort(compareText));
  for (const rule of DEPENDENT_ORDER) {
    const before = actual.findIndex(rule.before);
    const after = actual.findIndex(rule.after);
    const bothSent = before !== -1 && after !== -1;
    assert.ok(!bothSent || before < after, `request order: ${rule.reason}`);
  }
}

/** The wire form: `undefined` fields do not exist in JSON, so they do not exist here either. */
function toWire(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

describe("scrapeLinkedInProfile golden profiles", () => {
  it("full profile: positions, education, bio, location and logos in one request", async () => {
    const { expected, memory, profile } = await scrapeFixture("full");

    assert.equal(memory.requests.length, 1);
    assertSameRequests(memory.requests, expected.requests);
    assert.deepEqual(toWire(profile), expected.profile);
    assert.deepEqual(memory.scrolls, [], "the experience section was already on the page");
  });

  it("sparse profile: no bio and no education", async () => {
    const { expected, memory, profile } = await scrapeFixture("sparse");

    assert.ok(memory.requests.length <= 2);
    assertSameRequests(memory.requests, expected.requests);
    assert.deepEqual(toWire(profile), expected.profile);
    assert.ok(memory.scrolls.length > 0, "the missing bio makes the scraper scroll and wait");
    assert.ok(memory.scrolls.every((y) => y === 480));
  });

  it("voyager down: every call fails and the page DOM supplies the profile", async () => {
    const { expected, memory, profile } = await scrapeFixture("voyager-down");

    assert.equal(memory.requests.length, 3);
    assertSameRequests(memory.requests, expected.requests);
    assert.deepEqual(toWire(profile), expected.profile);
  });
});
