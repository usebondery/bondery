/**
 * Regression tests for biome/plugins/no-feature-env-read.grit.
 *
 * Grit cannot read the env manifest or the feature registry, so the rule carries a key list that
 * `scripts/pkg/generate-feature-registry.mjs` writes into it. These tests keep the rule honest in
 * three ways:
 *
 *   1. The committed rule equals what the generator renders from the real manifest and registry.
 *   2. The committed rule flags a read of EVERY key the manifest tags with a feature and every key
 *      a registry entry names. A rule that covers fewer keys than the registry fails here, which
 *      is the drift this feature exists to stop.
 *   3. The coverage test can fail: a copy of the rule with one key removed misses that key.
 *
 * Biome runs plugins only on files on disk, so each case is written into a throwaway project in
 * the OS temp directory with its own biome.json that loads the rule and nothing else.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { collectFeatureEnvKeys, renderFeatureEnvRule } from "../pkg/generate-feature-registry.mjs";

const { ENV_MANIFEST } = await import("@bondery/helpers/env");
const { FEATURE_REGISTRY } = await import("@bondery/helpers/features");

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const rulePath = join(repoRoot, "biome", "plugins", "no-feature-env-read.grit");
const biomeBin = createRequire(join(repoRoot, "package.json")).resolve("@biomejs/biome/bin/biome");
const DIAGNOSTIC_RE = /optional feature/u;

const keys = collectFeatureEnvKeys({ manifest: ENV_MANIFEST, registry: FEATURE_REGISTRY });
const [sampleKey] = keys;

/** Counts plugin diagnostics per file for one rule text and a set of `[path, source]` files. */
function lint(ruleText, files) {
  const dir = mkdtempSync(join(tmpdir(), "biome-feature-env-"));
  try {
    writeFileSync(join(dir, "rule.grit"), ruleText);
    writeFileSync(
      join(dir, "biome.json"),
      JSON.stringify({
        formatter: { enabled: false },
        linter: { enabled: true },
        plugins: ["./rule.grit"],
        root: true,
      }),
    );
    for (const [path, source] of files) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), `${source}\n`);
    }

    const result = spawnSync(
      process.execPath,
      [biomeBin, "lint", "--reporter=json", "--max-diagnostics=none", "."],
      { cwd: dir, encoding: "utf8" },
    );
    const report = JSON.parse(result.stdout);
    const counts = new Map();
    const pluginDiagnostics = report.diagnostics.filter(
      (diagnostic) => diagnostic.category === "plugin",
    );
    for (const diagnostic of pluginDiagnostics) {
      assert.match(diagnostic.message, DIAGNOSTIC_RE, "plugin failed to run");
      const file = diagnostic.location.path.replaceAll("\\", "/");
      counts.set(file, (counts.get(file) ?? 0) + 1);
    }
    return counts;
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
}

/** Source that reads one key as `process.env["K"]` and as `config.K`. */
const readsKey = (key) =>
  `declare const config: Record<string, string>;
export const fromEnv = process.env["${key}"];
export const fromConfig = config.${key};`;

const keyFile = (key) => `apps/api/src/covered/${key}.ts`;

/** Each case: [relative path, source, expected diagnostic count]. */
const SHAPE_CASES = [
  ["apps/api/src/shape-static.ts", `export const f = (c: any) => c.${sampleKey};`, 1],
  ["apps/api/src/shape-computed.ts", `export const f = process.env["${sampleKey}"];`, 1],
  ["apps/api/src/shape-optional.ts", `export const f = (c?: any) => c?.${sampleKey};`, 1],
  [
    "apps/api/src/shape-destructure.ts",
    `const { ${sampleKey} } = process.env;\nconst { ${sampleKey}: renamed } = process.env;\nexport const f = [${sampleKey}, renamed];`,
    2,
  ],
  [
    "apps/api/src/shape-call-argument.ts",
    `declare function read(env: unknown, key: string): string;\nexport const f = read(process.env, "${sampleKey}");\nexport const g = read(process.env, \`${sampleKey}\`);`,
    2,
  ],
  ["apps/webapp/src/shape-in-webapp.ts", `export const f = process.env["${sampleKey}"];`, 1],
  // Declarations and prose are not reads.
  [
    "apps/api/src/not-a-read.ts",
    `export type Config = { ${sampleKey}: string };
export const schema = { ${sampleKey}: { type: "string" } };
export const entry = { canonical: "${sampleKey}" };
export const list = ["${sampleKey}"];
export const message = "Set ${sampleKey} first";
export const other = process.env["BONDERY_UNRELATED_KEY"];
declare function define(spec: unknown): void;
define({ canonical: "${sampleKey}" });`,
    0,
  ],
  // The two places allowed to read, and test code.
  ["packages/helpers/src/features/reader.ts", readsKey(sampleKey), 0],
  ["apps/api/src/services/integrations/provider-clients.ts", readsKey(sampleKey), 0],
  ["apps/api/src/services/integrations/other-client.ts", readsKey(sampleKey), 2],
  ["apps/api/src/some.test.ts", readsKey(sampleKey), 0],
  ["apps/api/src/test/helper.ts", readsKey(sampleKey), 0],
  ["packages/helpers/src/other/reader.ts", readsKey(sampleKey), 2],
];

let committedRule;
let committedCounts;

/** Diagnostics the committed rule reported for one file. A function, so test bodies capture no `let`. */
const committedCount = (path) => committedCounts.get(path) ?? 0;

before(() => {
  committedRule = readFileSync(rulePath, "utf8");
  committedCounts = lint(committedRule, [
    ...keys.map((key) => [keyFile(key), readsKey(key), 2]),
    ...SHAPE_CASES,
  ]);
});

describe("no-feature-env-read Biome plugin", () => {
  it("covers at least the keys of the four features in the registry", () => {
    assert.ok(keys.length >= 11, `expected the manifest and registry keys, got ${keys.length}`);
  });

  it("is the file the generator renders from the manifest and the registry", () => {
    assert.equal(
      committedRule,
      renderFeatureEnvRule(keys),
      "biome/plugins/no-feature-env-read.grit is stale. Run `pnpm run generate:feature-registry`.",
    );
  });

  for (const key of keys) {
    it(`flags a read of ${key}`, () => {
      assert.equal(committedCount(keyFile(key)), 2);
    });
  }

  for (const [path, , expected] of SHAPE_CASES) {
    it(`reports ${expected} in ${path}`, () => {
      assert.equal(committedCount(path), expected);
    });
  }

  it("misses a key that the rule does not list, so the coverage cases can fail", () => {
    const [dropped] = keys;
    const staleRule = committedRule.replaceAll(`${dropped}|`, "");
    assert.notEqual(staleRule, committedRule, "the key was not in the rule text");

    const counts = lint(staleRule, [[keyFile(dropped), readsKey(dropped), 2]]);

    assert.equal(counts.get(keyFile(dropped)) ?? 0, 0);
  });

  it("covers a key added to the manifest after the rule was written, once regenerated", () => {
    const added = "BONDERY_PRIVATE_NEW_FEATURE_KEY";
    const manifest = [
      ...ENV_MANIFEST,
      { canonical: added, feature: "billing", requiredIn: [], targets: [] },
    ];
    const regenerated = renderFeatureEnvRule(
      collectFeatureEnvKeys({ manifest, registry: FEATURE_REGISTRY }),
    );

    const counts = lint(regenerated, [[keyFile(added), readsKey(added), 2]]);

    assert.equal(counts.get(keyFile(added)) ?? 0, 2);
    assert.notEqual(regenerated, committedRule);
  });
});
