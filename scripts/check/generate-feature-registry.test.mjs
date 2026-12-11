/**
 * Tests for `generate-feature-registry.mjs`: the docs page and the Grit rule it writes.
 *
 * The check compares regenerated text with the file on disk and never asks git. These cases run
 * in a temp directory with no repository, which proves it: a file that was never committed
 * passes, and a stale one fails.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { PAGE_PATH, RULE_PATH, renderFeaturePage } from "../pkg/generate-feature-registry.mjs";

const { ENV_MANIFEST } = await import("@bondery/helpers/env");
const { FEATURE_IDS, FEATURE_REGISTRY } = await import("@bondery/helpers/features");
const { FEATURE_STATES } = await import("@bondery/schemas/features");

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const script = join(repoRoot, "scripts", "pkg", "generate-feature-registry.mjs");

const EM_DASH = "—";
const DESCRIPTION_RE = /^description: (?<text>.*)$/mu;
const ADD_ENTRY_RE = /Add an entry for sso/u;
const NO_STATE_TEXT_RE = /no text for the state "paused"/u;
const GENERATE_FIX_RE = /pnpm run generate:feature-registry/u;
const PAGE_PATH_RE = new RegExp(PAGE_PATH.replace(".", "\\."), "u");
const LAST_UPDATED_RE = /^last_updated: .*$/mu;

let root;

function run(...args) {
  return spawnSync(process.execPath, [script, "--root", root, ...args], {
    cwd: repoRoot,
    encoding: "utf8",
  });
}

function read(path) {
  return readFileSync(join(root, path), "utf8");
}

function write(path, text) {
  writeFileSync(join(root, path), text);
}

const renderOptions = (overrides = {}) => ({
  ids: FEATURE_IDS,
  lastUpdated: "2026-01-01",
  manifest: ENV_MANIFEST,
  registry: FEATURE_REGISTRY,
  states: FEATURE_STATES,
  ...overrides,
});

before(() => {
  root = mkdtempSync(join(tmpdir(), "bondery-feature-registry-"));
  mkdirSync(join(root, "docs", "deploy"), { recursive: true });
  mkdirSync(join(root, "biome", "plugins"), { recursive: true });
});

after(() => {
  if (root) {
    rmSync(root, { force: true, recursive: true });
  }
});

describe("the generated feature page", () => {
  const page = renderFeaturePage(renderOptions());

  it("mentions every feature, every variable and every state", () => {
    const names = FEATURE_IDS.flatMap((id) => {
      const { enabledBy, requires } = FEATURE_REGISTRY[id];
      return [...requires, ...(enabledBy ? [enabledBy] : [])];
    });
    for (const name of [...names, ...FEATURE_STATES]) {
      assert.ok(page.includes(`\`${name}\``), `${name} is missing from the page`);
    }
  });

  it("follows the docs rules: one-line description of 140 to 160 characters, no em dash", () => {
    const description = DESCRIPTION_RE.exec(page)?.groups?.text ?? "";

    assert.ok(description.length >= 140 && description.length <= 160, String(description.length));
    assert.equal(page.includes(EM_DASH), false);
  });

  it("lists a feature that the registry gains, and refuses one that has no copy", () => {
    const registry = {
      ...FEATURE_REGISTRY,
      sso: {
        entitlement: "sso",
        id: "sso",
        requires: ["BONDERY_PRIVATE_SSO_KEY"],
        whenOff: "hidden",
      },
    };

    assert.throws(
      () => renderFeaturePage(renderOptions({ ids: [...FEATURE_IDS, "sso"], registry })),
      ADD_ENTRY_RE,
    );
  });

  it("refuses a state that has no text", () => {
    assert.throws(
      () => renderFeaturePage(renderOptions({ states: [...FEATURE_STATES, "paused"] })),
      NO_STATE_TEXT_RE,
    );
  });

  it("shows a paid-license entitlement when a feature declares one", () => {
    const registry = {
      ...FEATURE_REGISTRY,
      billing: { ...FEATURE_REGISTRY.billing, entitlement: "billing-pro" },
    };

    assert.ok(
      renderFeaturePage(renderOptions({ registry })).includes(
        "Needs the `billing-pro` entitlement",
      ),
    );
  });
});

describe("generate-feature-registry --check", () => {
  it("fails when the generated files do not exist, and names the fix", () => {
    const result = run("--check");

    assert.equal(result.status, 1);
    assert.match(result.stderr, PAGE_PATH_RE);
    assert.match(result.stderr, GENERATE_FIX_RE);
  });

  it("passes for a fresh file that no git repository has ever seen", () => {
    assert.equal(run().status, 0);

    const result = run("--check");

    assert.equal(result.status, 0, result.stderr);
  });

  it("fails when the page is stale", () => {
    write(PAGE_PATH, `${read(PAGE_PATH)}\nA hand edit that the registry did not produce.\n`);

    const result = run("--check");

    assert.equal(result.status, 1);
    assert.match(result.stderr, PAGE_PATH_RE);
    assert.match(result.stderr, GENERATE_FIX_RE);
  });

  it("fails when the Grit rule lost a key, and the repair makes it pass", () => {
    assert.equal(run().status, 0);
    write(RULE_PATH, read(RULE_PATH).replaceAll("BONDERY_PRIVATE_MAPS_KEY|", ""));

    assert.equal(run("--check").status, 1);
    assert.equal(run().status, 0);
    assert.equal(run("--check").status, 0);
  });

  it("does not count a different last_updated date as drift", () => {
    assert.equal(run().status, 0);
    write(PAGE_PATH, read(PAGE_PATH).replace(LAST_UPDATED_RE, "last_updated: 2020-02-02"));

    assert.equal(run("--check").status, 0);
  });

  it("writes nothing in check mode", () => {
    assert.equal(run().status, 0);
    const stale = `${read(PAGE_PATH)}\nstale\n`;
    write(PAGE_PATH, stale);

    run("--check");

    assert.equal(read(PAGE_PATH), stale);
  });
});
