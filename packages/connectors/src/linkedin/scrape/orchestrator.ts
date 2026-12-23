/**
 * Runs sections in dependency order, a few at a time, and turns every outcome into a result.
 */

import type {
  ScrapeContext,
  ScrapeReport,
  SectionErrorCode,
  SectionId,
  SectionResult,
  SectionScraper,
} from "#linkedin/scrape/contract.js";
import { mergeSections } from "#linkedin/scrape/merge.js";
import { LINKEDIN_SECTIONS } from "#linkedin/scrape/sections/index.js";
import type { VoyagerJsonResponse, VoyagerTransport } from "#linkedin/scrape/transport/types.js";

/** Sections that run at once. The cap keeps the request rate low. It is not about CPU. */
const MAX_CONCURRENT_SECTIONS = 2;

type BlockCode = Extract<SectionErrorCode, "auth-required" | "throttled">;

/** LinkedIn answers a throttled session with 429 or its own non-standard 999. */
const THROTTLE_STATUSES: ReadonlySet<number> = new Set([429, 999]);

interface Block {
  code: BlockCode;
  message: string;
  response: VoyagerJsonResponse;
}

function blockOf(response: VoyagerJsonResponse, path: string): Block | null {
  if (THROTTLE_STATUSES.has(response.status)) {
    return {
      code: "throttled",
      message: `LinkedIn answered ${response.status} for ${path}.`,
      response,
    };
  }
  if (response.authRedirect) {
    return {
      code: "auth-required",
      message: `LinkedIn redirected ${path} to a login wall.`,
      response,
    };
  }
  return null;
}

/** What the guard needs from the scrape: the block state and the clock. */
interface GuardState {
  deadlineAt: number;
  getBlock: () => Block | null;
  now: () => number;
  onBlock: (block: Block) => void;
}

/** The answer to a request the guard refuses to send after the deadline. No request leaves. */
const DEADLINE_RESPONSE: VoyagerJsonResponse = { authRedirect: false, body: null, status: 0 };

/**
 * Wraps the transport so every response is checked for a throttle or a login wall, whichever
 * section sent the request. After the first block it sends nothing and replays that response.
 * After the deadline it also sends nothing: a section that timed out keeps running unobserved,
 * and it must not keep sending requests to LinkedIn.
 */
function guardTransport(net: VoyagerTransport, state: GuardState): VoyagerTransport {
  const { getBlock, onBlock } = state;
  return {
    ...net,
    getJson: async (path, init) => {
      const existing = getBlock();
      if (existing) {
        return { ...existing.response, body: null };
      }
      if (state.now() >= state.deadlineAt) {
        return DEADLINE_RESPONSE;
      }
      const response = await net.getJson(path, init);
      const block = blockOf(response, path);
      if (block) {
        onBlock(block);
      }
      return response;
    },
  };
}

/** Only an aborted request or a failed `fetch` counts as a network error. Anything else is a bug. */
const NETWORK_MESSAGE_RE = /fetch|network/iu;

function errorCodeOf(error: unknown): "network" | "unknown" {
  if (error instanceof Error) {
    if (error.name === "AbortError") {
      return "network";
    }
    if (error instanceof TypeError && NETWORK_MESSAGE_RE.test(error.message)) {
      return "network";
    }
  }
  return "unknown";
}

function failedResult<T>(
  scraper: SectionScraper<T>,
  code: SectionErrorCode,
  message: string,
  elapsedMs: number,
): SectionResult<T> {
  return {
    elapsedMs,
    error: { code, message },
    hits: [],
    id: scraper.id,
    source: "none",
    status: "failed",
    value: null,
  };
}

/**
 * Runs one section. A throw becomes `failed`. Reaching the deadline becomes `failed` with code
 * `timeout`. The section's own promise cannot be cancelled, so it keeps running unobserved.
 */
async function runSection(
  scraper: SectionScraper<unknown>,
  ctx: ScrapeContext,
): Promise<SectionResult<unknown>> {
  const startedAt = ctx.now();
  const elapsed = (): number => ctx.now() - startedAt;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const work: Promise<SectionResult<unknown>> = Promise.resolve()
    .then(() => scraper.scrape(ctx))
    .catch((error: unknown) =>
      failedResult(
        scraper,
        errorCodeOf(error),
        error instanceof Error ? error.message : String(error),
        elapsed(),
      ),
    );
  const deadline = new Promise<SectionResult<unknown>>((resolve) => {
    timer = setTimeout(
      () => resolve(failedResult(scraper, "timeout", "The scrape deadline passed.", elapsed())),
      Math.max(0, ctx.deadlineAt - ctx.now()),
    );
  });

  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** A section that was running when LinkedIn blocked the session and produced no data. */
function blockedResult(result: SectionResult<unknown>, block: Block): SectionResult<unknown> {
  return {
    ...result,
    error: { code: block.code, message: block.message },
    source: "none",
    status: "blocked",
    value: null,
  };
}

function skippedResult(
  scraper: SectionScraper<unknown>,
  block: Block | null,
): SectionResult<unknown> {
  if (block) {
    return {
      elapsedMs: 0,
      error: { code: block.code, message: `Skipped. ${block.message}` },
      hits: [],
      id: scraper.id,
      source: "none",
      status: "blocked",
      value: null,
    };
  }
  return failedResult(scraper, "timeout", "Skipped. The scrape deadline passed.", 0);
}

/**
 * Scrapes every section of the profile `ctx.handle` and reports each outcome. Never throws.
 *
 * 1. Sections start in dependency order, at most `MAX_CONCURRENT_SECTIONS` at a time. A section
 *    starts when every dependency has settled, whatever its status. A dependency that is not in
 *    `scrapers` counts as settled.
 * 2. A throw becomes a `failed` result.
 * 3. The first `blocked` result (HTTP 429 or 999, or a redirect to a login wall) stops the
 *    scrape. Finished sections keep their results. Sections that were running and did not
 *    produce data report `blocked`. Sections that never started report `blocked` too.
 * 4. One deadline (`ctx.deadlineAt`) covers the profile. A section that misses it reports
 *    `failed` with code `timeout`.
 * 5. Identity is optional. Without it the handle supplies the name (see `mergeSections`).
 *
 * @param scrapers The sections to run. Tests pass fakes. Production uses the LinkedIn set.
 */
async function scrapeSections(
  ctx: ScrapeContext,
  scrapers: readonly SectionScraper<unknown>[] = LINKEDIN_SECTIONS,
): Promise<ScrapeReport> {
  // A holder, not a bare `let`: closures write it while this body awaits, and TypeScript would
  // narrow a `let` to its initial `null` here.
  const state: { block: Block | null } = { block: null };
  const guarded: ScrapeContext = {
    ...ctx,
    net: guardTransport(ctx.net, {
      deadlineAt: ctx.deadlineAt,
      getBlock: () => state.block,
      now: ctx.now,
      onBlock: (found) => {
        state.block ??= found;
      },
    }),
  };

  const results = new Map<SectionId, SectionResult<unknown>>();
  const knownIds = new Set(scrapers.map((scraper) => scraper.id));
  const pending = [...scrapers];
  const running = new Set<Promise<void>>();

  const canStart = (scraper: SectionScraper<unknown>): boolean =>
    scraper.dependsOn.every((id) => results.has(id) || !knownIds.has(id));
  const mayStartMore = (): boolean => state.block === null && ctx.now() < ctx.deadlineAt;

  const start = (scraper: SectionScraper<unknown>): void => {
    const task: Promise<void> = runSection(scraper, guarded).then((result) => {
      // A block makes any section without data unreliable: it was cut off, not empty.
      const { block } = state;
      results.set(
        scraper.id,
        block && result.status !== "ok" ? blockedResult(result, block) : result,
      );
      running.delete(task);
    });
    running.add(task);
  };

  while (pending.length > 0 || running.size > 0) {
    while (mayStartMore() && running.size < MAX_CONCURRENT_SECTIONS) {
      const index = pending.findIndex(canStart);
      if (index === -1) {
        break;
      }
      const [scraper] = pending.splice(index, 1);
      if (scraper) {
        start(scraper);
      }
    }
    if (running.size === 0) {
      break;
    }
    await Promise.race(running);
  }

  for (const scraper of pending) {
    results.set(
      scraper.id,
      mayStartMore()
        ? failedResult(scraper, "unknown", "The section dependencies cannot be satisfied.", 0)
        : skippedResult(scraper, state.block),
    );
  }

  const sections = scrapers.flatMap((scraper) => {
    const result = results.get(scraper.id);
    return result ? [result] : [];
  });
  // A section the profile does not have (`empty`) was read fully, so it counts as complete.
  const completeCount = sections.filter(
    (section) => section.status === "ok" || section.status === "empty",
  ).length;
  return {
    completeness: sections.length === 0 ? 0 : completeCount / sections.length,
    drift: sections.filter((s) => s.status === "layout-drift").map((s) => s.id),
    handle: ctx.handle,
    merged: mergeSections(ctx.handle, results),
    sections,
  };
}

export { MAX_CONCURRENT_SECTIONS, scrapeSections };
