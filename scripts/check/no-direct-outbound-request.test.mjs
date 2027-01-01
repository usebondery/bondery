/**
 * Regression tests for biome/plugins/no-direct-outbound-request.grit.
 *
 * Biome runs plugins only on files on disk (not on stdin), so each case is
 * written into a throwaway project in the OS temp directory with its own
 * biome.json that loads the plugin and nothing else.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const OUTBOUND_MODULE_RE = /fetchUntrustedUrl/u;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const pluginPath = join(repoRoot, "biome", "plugins", "no-direct-outbound-request.grit");
const biomeBin = createRequire(join(repoRoot, "package.json")).resolve("@biomejs/biome/bin/biome");

/** Each case: [relative path, source, expected diagnostic count]. */
const CASES = [
  ["apps/api/src/domains/import/x.ts", "export const f = (url: string) => fetch(url);", 1],
  [
    "apps/api/src/services/me/options.ts",
    "export const f = (url: string) => fetch(url, { signal: AbortSignal.timeout(1) });",
    1,
  ],
  ["apps/api/src/global.ts", "export const f = (url: string) => globalThis.fetch(url);", 1],
  [
    "apps/api/src/node-http.ts",
    `import http from "node:http";
import https from "node:https";
export const f = (url: string) => [http.get(url), http.request(url), https.get(url), https.request(url)];`,
    4,
  ],
  ["apps/api/src/lib/outbound/outbound-fetch.ts", "export const f = (u: string) => fetch(u);", 0],
  ["apps/api/src/lib/integrations/mapy-client.ts", "export const f = (u: string) => fetch(u);", 0],
  ["apps/api/src/lib/integrations/mapy.ts", "export const f = (u: string) => fetch(u);", 1],
  [
    "apps/api/src/with-deadline.ts",
    `import { fetchWithDeadline } from "@bondery/helpers/http/fetch-with-deadline";
export const f = (url: string) => fetchWithDeadline(url, undefined, { timeoutMs: 1 });`,
    1,
  ],
  ["apps/api/src/lib/integrations/other.ts", "export const f = (u: string) => fetch(u);", 1],
  ["apps/api/src/x.test.ts", "export const f = (u: string) => fetch(u);", 0],
  [
    "apps/api/src/handler.ts",
    "export const f = (handler: { fetch: (r: Request) => unknown }, r: Request) => handler.fetch(r);",
    0,
  ],
  ["apps/webapp/src/client.ts", "export const f = (u: string) => fetch(u);", 0],
];

let projectDir;
const counts = new Map();

before(() => {
  projectDir = mkdtempSync(join(tmpdir(), "biome-outbound-request-"));
  copyFileSync(pluginPath, join(projectDir, "rule.grit"));
  writeFileSync(
    join(projectDir, "biome.json"),
    JSON.stringify({
      formatter: { enabled: false },
      linter: { enabled: true },
      plugins: ["./rule.grit"],
      root: true,
    }),
  );
  for (const [path, source] of CASES) {
    mkdirSync(dirname(join(projectDir, path)), { recursive: true });
    writeFileSync(join(projectDir, path), `${source}\n`);
  }

  const result = spawnSync(
    process.execPath,
    [biomeBin, "lint", "--reporter=json", "--max-diagnostics=none", "."],
    { cwd: projectDir, encoding: "utf8" },
  );
  const report = JSON.parse(result.stdout);
  for (const diagnostic of report.diagnostics) {
    if (diagnostic.category !== "plugin") {
      continue;
    }
    assert.match(diagnostic.message, OUTBOUND_MODULE_RE, "plugin failed to run");
    const file = diagnostic.location.path.replaceAll("\\", "/");
    counts.set(file, (counts.get(file) ?? 0) + 1);
  }
});

after(() => {
  if (projectDir) {
    rmSync(projectDir, { force: true, recursive: true });
  }
});

describe("no-direct-outbound-request Biome plugin", () => {
  for (const [path, , expected] of CASES) {
    it(`reports ${expected} in ${path}`, () => {
      assert.equal(counts.get(path) ?? 0, expected);
    });
  }
});
