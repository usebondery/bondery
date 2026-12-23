/**
 * Orchestrator rules, tested with fake sections so each rule is isolated:
 * errors, blocks, the deadline, concurrency, dependency order and optional identity.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createMemoryHost,
  type MemoryHost,
  type VoyagerRoute,
} from "#linkedin/scrape/__fixtures__/memoryHost.js";
import { HANDLE } from "#linkedin/scrape/__fixtures__/sectionHarness.js";
import { createScrapeContext } from "#linkedin/scrape/context.js";
import type {
  ScrapeContext,
  SectionId,
  SectionResult,
  SectionScraper,
} from "#linkedin/scrape/contract.js";
import { MAX_CONCURRENT_SECTIONS, scrapeSections } from "#linkedin/scrape/orchestrator.js";

const EMPTY_PAGE = "<!doctype html><html><body><main><h1>Soraya Whitlock</h1></main></body></html>";
const ALL_IDS: SectionId[] = ["identity", "location", "bio", "workHistory", "education"];

function okResult(id: SectionId, value: unknown = id): SectionResult<unknown> {
  return { elapsedMs: 0, hits: [], id, source: "voyager", status: "ok", value };
}

interface FakeOptions {
  dependsOn?: SectionId[];
  scrape?: (ctx: ScrapeContext) => Promise<SectionResult<unknown>>;
}

function fake(id: SectionId, options: FakeOptions = {}): SectionScraper<unknown> {
  return {
    dependsOn: options.dependsOn ?? [],
    id,
    presence: () => "present",
    scrape: options.scrape ?? (() => Promise.resolve(okResult(id))),
  };
}

interface Run {
  memory: MemoryHost;
  report: Awaited<ReturnType<typeof scrapeSections>>;
}

async function run(
  scrapers: SectionScraper<unknown>[],
  options: { deadlineMs?: number; now?: () => number; routes?: VoyagerRoute[] } = {},
): Promise<Run> {
  const memory = createMemoryHost({
    html: EMPTY_PAGE,
    now: options.now,
    routes: options.routes ?? [],
  });
  const ctx = createScrapeContext(memory.host, HANDLE, {
    deadlineMs: options.deadlineMs ?? 60_000,
  });
  return { memory, report: await scrapeSections(ctx, scrapers) };
}

function statusOf(report: Run["report"], id: SectionId): string | undefined {
  return report.sections.find((section) => section.id === id)?.status;
}

function resultOf(report: Run["report"], id: SectionId): SectionResult<unknown> | undefined {
  return report.sections.find((section) => section.id === id);
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

describe("scrapeSections errors", () => {
  it("turns a throw into a failed result and keeps the other sections", async () => {
    const { report } = await run([
      fake("identity"),
      fake("bio", {
        scrape: () => {
          throw new Error("boom");
        },
      }),
      fake("education"),
    ]);

    const bio = resultOf(report, "bio");
    assert.equal(bio?.status, "failed");
    assert.deepEqual(bio?.error, { code: "unknown", message: "boom" });
    assert.equal(statusOf(report, "identity"), "ok");
    assert.equal(statusOf(report, "education"), "ok");
  });

  it("turns a rejection into a failed result", async () => {
    const { report } = await run([
      fake("bio", { scrape: () => Promise.reject(new Error("rejected")) }),
    ]);

    assert.equal(resultOf(report, "bio")?.error?.message, "rejected");
  });

  it("maps an aborted request to the network code", async () => {
    const { report } = await run([
      fake("bio", {
        scrape: () => {
          throw new DOMException("The operation was aborted.", "AbortError");
        },
      }),
    ]);
    assert.equal(resultOf(report, "bio")?.error?.code, "network");
  });

  it("does not throw when every section throws", async () => {
    const { report } = await run(
      ALL_IDS.map((id) =>
        fake(id, {
          scrape: () => {
            throw new Error(`${id} broke`);
          },
        }),
      ),
    );
    assert.equal(report.completeness, 0);
    assert.ok(report.sections.every((section) => section.status === "failed"));
  });
});

describe("scrapeSections blocks", () => {
  const cases: { label: string; route: VoyagerRoute; code: string }[] = [
    { code: "throttled", label: "429", route: { match: "/second", status: 429 } },
    { code: "throttled", label: "999", route: { match: "/second", status: 999 } },
    {
      code: "auth-required",
      label: "a login-wall redirect",
      route: { authRedirect: true, match: "/second" },
    },
  ];

  for (const { code, label, route } of cases) {
    it(`${label} in the second section blocks it, keeps the first and stops the third`, async () => {
      const { memory, report } = await run(
        [
          fake("identity", {
            scrape: async (ctx) => {
              await ctx.net.getJson("/voyager/api/first");
              return okResult("identity");
            },
          }),
          fake("workHistory", {
            dependsOn: ["identity"],
            scrape: async (ctx) => {
              await ctx.net.getJson("/voyager/api/second");
              return { ...okResult("workHistory"), status: "empty", value: null };
            },
          }),
          fake("education", {
            dependsOn: ["workHistory"],
            scrape: async (ctx) => {
              await ctx.net.getJson("/voyager/api/third");
              return okResult("education");
            },
          }),
        ],
        { routes: [route] },
      );

      assert.equal(statusOf(report, "identity"), "ok");
      assert.equal(resultOf(report, "identity")?.value, "identity");
      assert.equal(statusOf(report, "workHistory"), "blocked");
      assert.equal(resultOf(report, "workHistory")?.error?.code, code);
      assert.equal(statusOf(report, "education"), "blocked");
      assert.equal(resultOf(report, "education")?.error?.code, code);
      assert.deepEqual(memory.requests, ["/voyager/api/first", "/voyager/api/second"]);
    });
  }

  it("sends no request after a block, even from a section that is already running", async () => {
    const { memory, report } = await run(
      [
        fake("identity", {
          scrape: async (ctx) => {
            await ctx.net.getJson("/voyager/api/block");
            return okResult("identity");
          },
        }),
        fake("workHistory", {
          scrape: async (ctx) => {
            await sleep(20);
            const late = await ctx.net.getJson("/voyager/api/late");
            return late.body === null
              ? { ...okResult("workHistory"), status: "failed" }
              : okResult("workHistory");
          },
        }),
      ],
      {
        routes: [
          { match: "/block", status: 429 },
          { body: { ok: true }, match: "/late" },
        ],
      },
    );

    assert.deepEqual(memory.requests, ["/voyager/api/block"]);
    assert.equal(statusOf(report, "workHistory"), "blocked");
    assert.equal(statusOf(report, "identity"), "ok", "a section that has data keeps it");
  });
});

describe("scrapeSections deadline", () => {
  it("reports timeout for a section that misses the deadline and keeps the rest", async () => {
    const never = (): Promise<SectionResult<unknown>> =>
      new Promise(() => {
        // Never settles: a section that hangs.
      });
    const { report } = await run(
      [
        fake("identity"),
        fake("bio", { scrape: never }),
        fake("education", { dependsOn: ["bio"], scrape: never }),
      ],
      { deadlineMs: 40 },
    );

    assert.equal(statusOf(report, "identity"), "ok");
    assert.equal(statusOf(report, "bio"), "failed");
    assert.equal(resultOf(report, "bio")?.error?.code, "timeout");
    assert.equal(resultOf(report, "education")?.error?.code, "timeout");
  });

  it("sends no request after the deadline, even from a section that timed out", async () => {
    const startedAt = Date.now();
    const { memory, report } = await run(
      [
        fake("bio", {
          scrape: async (ctx) => {
            await ctx.net.getJson("/voyager/api/before");
            await sleep(80);
            const late = await ctx.net.getJson("/voyager/api/after");
            return late.body === null ? { ...okResult("bio"), status: "failed" } : okResult("bio");
          },
        }),
      ],
      {
        deadlineMs: 40,
        now: () => Date.now() - startedAt,
        routes: [{ body: { ok: true }, match: "/api/" }],
      },
    );
    await sleep(120);

    assert.equal(resultOf(report, "bio")?.error?.code, "timeout");
    assert.deepEqual(memory.requests, ["/voyager/api/before"]);
  });

  it("starts no section when the deadline has already passed", async () => {
    let started = 0;
    const counting = fake("bio", {
      scrape: () => {
        started += 1;
        return Promise.resolve(okResult("bio"));
      },
    });
    const memory = createMemoryHost({ html: EMPTY_PAGE, routes: [] });
    const ctx = { ...createScrapeContext(memory.host, HANDLE), deadlineAt: -1 };

    const report = await scrapeSections(ctx, [counting]);

    assert.equal(started, 0);
    assert.equal(resultOf(report, "bio")?.error?.code, "timeout");
  });
});

describe("scrapeSections concurrency", () => {
  it("never runs more than the cap at once, and reaches it", async () => {
    let inFlight = 0;
    let peak = 0;
    const measured = (id: SectionId): SectionScraper<unknown> =>
      fake(id, {
        scrape: async () => {
          inFlight += 1;
          peak = Math.max(peak, inFlight);
          await sleep(15);
          inFlight -= 1;
          return okResult(id);
        },
      });

    const { report } = await run(ALL_IDS.map(measured));

    assert.equal(MAX_CONCURRENT_SECTIONS, 2);
    assert.ok(peak <= MAX_CONCURRENT_SECTIONS, `peak ${peak} is over the cap`);
    assert.equal(peak, MAX_CONCURRENT_SECTIONS, "five independent sections fill both slots");
    assert.equal(report.completeness, 1);
  });
});

describe("scrapeSections dependency order", () => {
  it("starts a section only after its dependency settled, whatever the status", async () => {
    const events: string[] = [];
    const tracked = (
      id: SectionId,
      dependsOn: SectionId[],
      throws = false,
    ): SectionScraper<unknown> =>
      fake(id, {
        dependsOn,
        scrape: async () => {
          events.push(`start ${id}`);
          await sleep(10);
          events.push(`end ${id}`);
          if (throws) {
            throw new Error("identity is optional");
          }
          return okResult(id);
        },
      });

    const { report } = await run([
      tracked("location", ["identity"]),
      tracked("identity", [], true),
      tracked("bio", ["identity"]),
    ]);

    assert.ok(events.indexOf("end identity") < events.indexOf("start location"));
    assert.ok(events.indexOf("end identity") < events.indexOf("start bio"));
    assert.equal(statusOf(report, "identity"), "failed");
    assert.equal(
      statusOf(report, "location"),
      "ok",
      "a failed dependency does not stop dependents",
    );
  });

  it("fails sections whose dependencies form a cycle instead of hanging", async () => {
    const { report } = await run([
      fake("identity", { dependsOn: ["bio"] }),
      fake("bio", { dependsOn: ["identity"] }),
    ]);
    assert.equal(statusOf(report, "identity"), "failed");
    assert.equal(statusOf(report, "bio"), "failed");
  });
});

describe("scrapeSections report", () => {
  it("takes the name from the handle when identity fails", async () => {
    const { report } = await run([
      fake("identity", {
        scrape: () => {
          throw new Error("no topcard");
        },
      }),
      fake("bio", { scrape: () => Promise.resolve(okResult("bio", "A short bio.")) }),
    ]);

    assert.equal(report.merged.firstName, "Soraya");
    assert.equal(report.merged.lastName, "Whitlock");
    assert.equal(report.merged.linkedinBio, "A short bio.");
    assert.deepEqual(report.merged.workHistory, []);
  });

  it("lists drifted sections and counts completeness", async () => {
    const drift = (id: SectionId): SectionScraper<unknown> =>
      fake(id, {
        scrape: () =>
          Promise.resolve({
            ...okResult(id),
            error: { code: "selector-miss", message: "x" },
            hits: ["h2"],
            status: "layout-drift",
            value: null,
          }),
      });

    const { report } = await run([
      fake("identity"),
      drift("bio"),
      drift("education"),
      fake("location"),
    ]);

    assert.deepEqual(report.drift, ["bio", "education"]);
    assert.equal(report.completeness, 0.5);
    assert.equal(report.handle, HANDLE);
    assert.deepEqual(
      report.sections.map((section) => section.id),
      ["identity", "bio", "education", "location"],
      "results follow the order of the sections passed in",
    );
  });

  it("counts a section the profile does not have as complete", async () => {
    const withStatus = (id: SectionId, status: SectionResult<unknown>["status"]) =>
      fake(id, {
        scrape: () =>
          Promise.resolve({
            ...okResult(id),
            status,
            value: status === "ok" ? id : null,
          }),
      });

    const { report } = await run([
      withStatus("identity", "ok"),
      withStatus("education", "empty"),
      withStatus("bio", "failed"),
      withStatus("workHistory", "layout-drift"),
    ]);

    assert.equal(report.completeness, 0.5, "ok and empty count; failed and drift do not");
  });
});
