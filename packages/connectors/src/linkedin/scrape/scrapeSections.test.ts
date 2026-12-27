/**
 * `scrapeSections` over the real LinkedIn sections and the golden fixtures: the report agrees
 * with the golden profile, names the status of each section, and survives a throttled session.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMemoryHost, withFakeTimers } from "#linkedin/scrape/__fixtures__/memoryHost.js";
import { loadFixture } from "#linkedin/scrape/__fixtures__/sectionHarness.js";
import { createScrapeContext } from "#linkedin/scrape/context.js";
import type { SectionId, SectionStatus } from "#linkedin/scrape/contract.js";
import { scrapeSections } from "#linkedin/scrape/orchestrator.js";

/** The wire form: `undefined` fields do not exist in JSON, so they do not exist here either. */
function toWire(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

async function scrapeFixture(
  name: string,
  mutate?: (
    routes: ReturnType<typeof loadFixture>["routes"],
  ) => ReturnType<typeof loadFixture>["routes"],
) {
  const fixture = loadFixture(name);
  const memory = createMemoryHost({
    html: fixture.html,
    routes: mutate ? mutate(fixture.routes) : fixture.routes,
  });
  const ctx = createScrapeContext(memory.host, fixture.handle);
  const report = await withFakeTimers(() => scrapeSections(ctx));
  return { fixture, memory, report };
}

function statuses(
  report: Awaited<ReturnType<typeof scrapeSections>>,
): Record<SectionId, SectionStatus> {
  return Object.fromEntries(
    report.sections.map((section) => [section.id, section.status]),
  ) as Record<SectionId, SectionStatus>;
}

describe("scrapeSections on the golden profiles", () => {
  it("full: every section is ok and the merge is the golden profile", async () => {
    const { fixture, report } = await scrapeFixture("full");

    assert.deepEqual(statuses(report), {
      bio: "ok",
      education: "ok",
      identity: "ok",
      location: "ok",
      workHistory: "ok",
    });
    assert.equal(report.completeness, 1);
    assert.deepEqual(report.drift, []);
    assert.deepEqual(toWire(report.merged), fixture.expectedProfile);
  });

  it("sparse: absent sections are empty, not failed", async () => {
    const { fixture, report } = await scrapeFixture("sparse");

    assert.equal(statuses(report).education, "empty");
    assert.equal(statuses(report).bio, "empty");
    assert.equal(statuses(report).identity, "ok");
    assert.deepEqual(toWire(report.merged), fixture.expectedProfile);
  });

  it("voyager down: the page supplies the data and location fails", async () => {
    const { fixture, report } = await scrapeFixture("voyager-down");

    assert.equal(statuses(report).location, "failed");
    assert.equal(statuses(report).workHistory, "ok");
    assert.equal(report.sections.find((s) => s.id === "workHistory")?.source, "dom");
    assert.deepEqual(toWire(report.merged), fixture.expectedProfile);
  });

  it("a throttled session blocks the sections that had no data and keeps the page data", async () => {
    const { memory, report } = await scrapeFixture("full", (routes) =>
      routes.map((route) => ({ ...route, status: 429 })),
    );

    const blocked = report.sections.filter((section) => section.status === "blocked");
    assert.ok(blocked.length > 0, "location has no page source, so it is blocked");
    assert.ok(blocked.every((section) => section.error?.code === "throttled"));
    assert.equal(statuses(report).workHistory, "ok", "the page still has the Experience card");
    assert.ok(report.merged.workHistory.length > 0);
    assert.ok(memory.requests.length < 13, "the golden full profile sends 13 requests");
  });
});

describe("scrapeSections: location from a response that did not arrive", () => {
  /** The sparse member stores no location, so a healthy session reports `empty` for it. */
  const cases = [
    { code: "throttled", label: "429", route: { status: 429 }, status: "blocked" },
    { code: "throttled", label: "999", route: { status: 999 }, status: "blocked" },
    {
      code: "auth-required",
      label: "a login-wall redirect",
      route: { authRedirect: true },
      status: "blocked",
    },
    { code: "unknown", label: "a 500", route: { status: 500 }, status: "failed" },
  ] as const;

  for (const { code, label, route, status } of cases) {
    it(`${label} on every Voyager call reports location ${status}, never empty`, async () => {
      const { report } = await scrapeFixture("sparse", (routes) =>
        routes.map((entry) => ({ ...entry, ...route })),
      );

      const location = report.sections.find((section) => section.id === "location");
      assert.equal(location?.status, status);
      assert.equal(location?.error?.code, code);
    });
  }
});
