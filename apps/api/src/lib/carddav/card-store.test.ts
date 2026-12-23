import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatFirstSyncToken, formatSyncToken, parseSyncToken } from "./card-store.js";

const GENERATION = "0192f0aa-0000-7000-8000-000000000001";
const HREF = "0192f0aa-0000-7000-8000-0000000000aa.vcf";
const FIRST_SYNC_PAGE_MARKER = /-f-7-/u;

describe("sync tokens", () => {
  it("round-trips a watermark", () => {
    const token = formatSyncToken(GENERATION, 42n);
    assert.deepEqual(parseSyncToken(token), {
      generation: GENERATION,
      kind: "watermark",
      revision: 42n,
    });
  });

  it("round-trips a first-sync page, including a percent-encoded href", () => {
    const href = "group name.vcf";
    const token = formatFirstSyncToken(GENERATION, 7n, href);
    assert.match(token, FIRST_SYNC_PAGE_MARKER);
    assert.deepEqual(parseSyncToken(token), {
      generation: GENERATION,
      href,
      kind: "first",
      snapshotRevision: 7n,
    });
  });

  it("reads the sample first-sync href used by person cards", () => {
    const token = formatFirstSyncToken(GENERATION, 3n, HREF);
    const parsed = parseSyncToken(token);
    assert.equal(parsed?.kind, "first");
    assert.equal(parsed?.kind === "first" && parsed.href, HREF);
  });

  it("rejects garbage, a watermark with a fractional revision, and an empty first-sync href", () => {
    assert.equal(parseSyncToken("garbage"), null);
    assert.equal(parseSyncToken(`${formatSyncToken(GENERATION, 1n)}.5`), null);
    assert.equal(parseSyncToken(`https://usebondery.com/ns/sync/${GENERATION}-f-1-`), null);
  });
});
