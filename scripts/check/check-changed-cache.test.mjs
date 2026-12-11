import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";

import { CHECKS, isBiomeFile, isBiomeRuleFile } from "./check-changed.mjs";
import {
  biomeWriteTargets,
  checkFingerprint,
  checkInputFiles,
  emptyCache,
  hashFiles,
  loadCache,
  planRunnableChecks,
  recordPassingChecks,
  saveCache,
  shouldSkipCheck,
} from "./check-changed-cache.mjs";

const docsCheck = CHECKS.find((check) => check.name === "docs");
const openapiCheck = CHECKS.find((check) => check.name === "openapi");
const stopgapCheck = CHECKS.find((check) => check.name === "stopgap-wording");
const biomeCheck = CHECKS.find((check) => check.name === "biome");
const tmpDirs = [];

after(() => {
  for (const dir of tmpDirs) {
    rmSync(dir, { force: true, recursive: true });
  }
});

function tempDir(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tmpDirs.push(dir);
  return dir;
}

describe("check-changed cache fingerprints", () => {
  it("selects Biome write targets that drifted from the cache", () => {
    const files = ["apps/api/src/a.ts", "apps/api/src/b.ts"];
    const hashes = { "apps/api/src/a.ts": "aaa", "apps/api/src/b.ts": "bbb" };
    assert.deepEqual(
      biomeWriteTargets(
        files,
        hashes,
        { "apps/api/src/a.ts": "aaa", "apps/api/src/b.ts": "bbb" },
        false,
      ),
      [],
    );
    assert.deepEqual(biomeWriteTargets(files, hashes, { "apps/api/src/a.ts": "aaa" }, false), [
      "apps/api/src/b.ts",
    ]);
    assert.deepEqual(biomeWriteTargets(files, hashes, hashes, true), files);
  });

  it("includes only files that alone would select the check", () => {
    assert.ok(docsCheck);
    assert.ok(openapiCheck);
    assert.ok(stopgapCheck);
    const files = ["apps/api/src/main.ts", "docs/a.mdx"];
    assert.deepEqual(checkInputFiles(openapiCheck, files), ["apps/api/src/main.ts"]);
    assert.deepEqual(checkInputFiles(docsCheck, files), ["docs/a.mdx"]);
    assert.deepEqual(checkInputFiles(stopgapCheck, files), files);
  });

  it("skips a check when its input fingerprint still matches", () => {
    assert.ok(docsCheck);
    const files = ["docs/a.mdx", "apps/api/src/main.ts"];
    const hashes = { "apps/api/src/main.ts": "2", "docs/a.mdx": "1" };
    const fingerprint = checkFingerprint(checkInputFiles(docsCheck, files), hashes);
    const cache = emptyCache("abc");
    cache.checks.docs = { fingerprint };
    assert.equal(shouldSkipCheck(cache, "docs", fingerprint), true);
    assert.equal(
      shouldSkipCheck(
        cache,
        "docs",
        checkFingerprint(checkInputFiles(docsCheck, files), { ...hashes, "docs/a.mdx": "changed" }),
      ),
      false,
    );
  });
});

describe("check-changed cache plan", () => {
  it("plans Biome on drifted files and skips a cached docs check", () => {
    assert.ok(biomeCheck);
    assert.ok(docsCheck);
    const files = ["apps/api/src/a.ts", "docs/a.mdx"];
    const hashes = { "apps/api/src/a.ts": "new", "docs/a.mdx": "same" };
    const cache = emptyCache("abc");
    cache.biomeHashes = { "apps/api/src/a.ts": "old" };
    cache.checks.docs = { fingerprint: checkFingerprint(["docs/a.mdx"], hashes) };
    const planned = planRunnableChecks({
      cache,
      files,
      hashes,
      isBiomeFile,
      isBiomeRuleFile,
      plan: [biomeCheck, docsCheck],
    });
    assert.deepEqual(
      planned.runnable.map((check) => check.name),
      ["biome"],
    );
    assert.deepEqual(
      planned.skipped.map((check) => check.name),
      ["docs"],
    );
    assert.deepEqual(planned.biomeTargets, ["apps/api/src/a.ts"]);
  });

  it("drops a failed check from the cache and records Biome hashes after a pass", () => {
    const files = ["apps/api/src/a.ts"];
    const hashes = { "apps/api/src/a.ts": "aaa" };
    const cache = emptyCache("abc");
    cache.checks.types = { fingerprint: "stale" };
    const next = recordPassingChecks(
      cache,
      [
        { check: { name: "biome", when: () => true }, code: 0 },
        { check: { name: "types", when: () => true }, code: 1 },
      ],
      files,
      hashes,
      files,
    );
    assert.equal(next.biomeHashes["apps/api/src/a.ts"], "aaa");
    assert.equal(next.checks.types, undefined);
  });

  it("ignores a cache from a different merge base", () => {
    const path = join(tempDir("bondery-check-changed-cache-"), "cache.json");
    saveCache({ ...emptyCache("old"), checks: { docs: { fingerprint: "x" } } }, path);
    assert.deepEqual(loadCache("new", path).checks, {});
    assert.equal(loadCache("old", path).checks.docs.fingerprint, "x");
  });

  it("hashes files from disk", () => {
    const dir = tempDir("bondery-check-changed-hash-");
    mkdirSync(join(dir, "apps/api/src"), { recursive: true });
    writeFileSync(join(dir, "apps/api/src/a.ts"), " cons t x = 1;\n");
    const hashes = hashFiles(dir, ["apps/api/src/a.ts"]);
    assert.equal(hashes["apps/api/src/a.ts"].length, 64);
    writeFileSync(join(dir, "apps/api/src/a.ts"), "const x = 1;\n");
    assert.notEqual(
      hashFiles(dir, ["apps/api/src/a.ts"])["apps/api/src/a.ts"],
      hashes["apps/api/src/a.ts"],
    );
  });
});
