/**
 * Tests for `sync-package-exports.mjs --check`.
 *
 * The check exists because `tsc` cannot see a missing subpath export: every export's `types`
 * condition points at `src/`, so `@bondery/helpers/features` type-checked while Node failed to
 * resolve its `dist/` side and the API could not boot. These cases build a small tree, let the
 * generator write it, then break it the way that bug did.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const script = join(repoRoot, "scripts", "pkg", "sync-package-exports.mjs");

/** The packages the script manages. The script reads every one, so the fixture needs all. */
const PACKAGES = [
  "branding",
  "db",
  "emails",
  "helpers",
  "mantine-next",
  "schemas",
  "translations",
  "vcard",
];

const FEATURES_SUBPATH = "./features";

const IN_SYNC = /8 package\(s\) in sync/u;
const IMPORTS_DIFFERS = /field "imports" differs/u;
const SOURCE_CONDITIONS = ["@bondery/source", "development"];
const HELPERS_MANIFEST = /packages\/helpers\/package\.json/u;
const MISSING_FEATURES = /missing export "\.\/features"/u;
const SYNC_FIX = /pnpm run sync-exports/u;
const RESOLUTION_ERROR = /ERR_MODULE_NOT_FOUND/u;
const STALE_DELETED = /stale export "\.\/deleted-module"/u;
const FEATURES_DIFFERS = /export "\.\/features" differs/u;
const MISSING_ANALYTICS = /missing export "\.\/features\/analytics"/u;

let root;

function writeFile(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function run(...args) {
  return spawnSync(process.execPath, [script, "--root", root, ...args], { encoding: "utf8" });
}

function packageJsonPath(name) {
  return join(root, "packages", name, "package.json");
}

/** Reads package.json, lets `change` edit it, and writes it back. */
function editPackage(name, change) {
  const pkg = JSON.parse(readFileSync(packageJsonPath(name), "utf8"));
  change(pkg);
  writeFileSync(packageJsonPath(name), `${JSON.stringify(pkg, null, 2)}\n`);
}

function hasExport(name, subpath) {
  return subpath in JSON.parse(readFileSync(packageJsonPath(name), "utf8")).exports;
}

/** Removes `subpath` from the exports map, the way a stale exports map looks. */
function dropExport(name, subpath) {
  editPackage(name, (pkg) => Reflect.deleteProperty(pkg.exports, subpath));
}

/** Every case starts from a freshly generated, in-sync tree. */
function regenerate() {
  const result = run();
  assert.equal(result.status, 0, result.stderr);
}

before(() => {
  root = mkdtempSync(join(tmpdir(), "bondery-sync-exports-"));
  for (const name of PACKAGES) {
    const manifest = JSON.stringify({ name: `@bondery/${name}` });
    writeFile(packageJsonPath(name), `${manifest}\n`);
    writeFile(join(root, "packages", name, "src", "index.ts"), "export {};\n");
  }
  // A directory barrel, which is what `@bondery/helpers/features` is.
  writeFile(join(root, "packages", "helpers", "src", "features", "index.ts"), "export {};\n");
});

after(() => {
  if (root) {
    rmSync(root, { force: true, recursive: true });
  }
});

describe("sync-package-exports --check", () => {
  it("passes on a tree the generator just wrote", () => {
    regenerate();

    const result = run("--check");

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, IN_SYNC);
  });

  it("writes nothing", () => {
    regenerate();
    const manifest = packageJsonPath("helpers");
    dropExport("helpers", FEATURES_SUBPATH);
    const contentBefore = readFileSync(manifest, "utf8");

    const result = run("--check");

    assert.equal(result.status, 1);
    assert.equal(readFileSync(manifest, "utf8"), contentBefore);
  });

  it("fails on a missing ./features entry and names the package, the subpath and the fix", () => {
    regenerate();
    assert.ok(hasExport("helpers", FEATURES_SUBPATH), "the generator should emit ./features");
    dropExport("helpers", FEATURES_SUBPATH);

    const result = run("--check");

    assert.equal(result.status, 1);
    assert.match(result.stderr, HELPERS_MANIFEST);
    assert.match(result.stderr, MISSING_FEATURES);
    assert.match(result.stderr, SYNC_FIX);
    assert.match(result.stderr, RESOLUTION_ERROR);
  });

  it("fails on an entry whose source module is gone", () => {
    regenerate();
    editPackage("schemas", (pkg) => {
      pkg.exports["./deleted-module"] = pkg.exports["./*"];
    });

    const result = run("--check");

    assert.equal(result.status, 1);
    assert.match(result.stderr, STALE_DELETED);
  });

  it("fails on an entry that points somewhere else", () => {
    regenerate();
    editPackage("helpers", (pkg) => {
      pkg.exports[FEATURES_SUBPATH] = { import: "./dist/wrong.js" };
    });

    const result = run("--check");

    assert.equal(result.status, 1);
    assert.match(result.stderr, FEATURES_DIFFERS);
  });

  it("does not count key order as drift, because Biome owns it", () => {
    regenerate();
    editPackage("helpers", (pkg) => {
      pkg.exports = Object.fromEntries(Object.entries(pkg.exports).reverse());
    });

    assert.equal(run("--check").status, 0);
  });

  it("points every entry at src under the source conditions, ahead of default", () => {
    regenerate();
    const pkg = JSON.parse(readFileSync(packageJsonPath("helpers"), "utf8"));

    for (const entry of [pkg.exports["."], pkg.exports[FEATURES_SUBPATH], pkg.imports["#*.js"]]) {
      const keys = Object.keys(entry);
      assert.deepEqual(keys.slice(0, 2), SOURCE_CONDITIONS);
      assert.ok(keys.indexOf("default") > 1, "source conditions must precede default");
    }
    assert.equal(pkg.exports["."]["@bondery/source"], "./src/index.ts");
    assert.equal(pkg.imports["#*.js"].development, "./src/*.ts");
  });

  it("gives every .tsx module an exact # key, because Turbopack does not map .js to .tsx", () => {
    writeFile(join(root, "packages", "emails", "src", "shared", "Body.tsx"), "export {};\n");
    regenerate();
    const pkg = JSON.parse(readFileSync(packageJsonPath("emails"), "utf8"));

    assert.deepEqual(pkg.imports["#shared/Body.js"], {
      "@bondery/source": "./src/shared/Body.tsx",
      default: ["./dist/shared/Body.js", "./src/shared/Body.tsx"],
      development: "./src/shared/Body.tsx",
    });

    rmSync(join(root, "packages", "emails", "src", "shared", "Body.tsx"));
  });

  it("exports only the listed modules of @bondery/db", () => {
    regenerate();
    const pkg = JSON.parse(readFileSync(packageJsonPath("db"), "utf8"));

    assert.deepEqual(
      Object.keys(pkg.exports).sort((a, b) => Number(a > b) - Number(a < b)),
      [".", "./client", "./release-migrate"],
    );
  });

  it("fails when the imports map drifts", () => {
    regenerate();
    editPackage("vcard", (pkg) => {
      pkg.imports = { "#*": ["./dist/*"] };
    });

    const result = run("--check");

    assert.equal(result.status, 1);
    assert.match(result.stderr, IMPORTS_DIFFERS);
  });

  it("fails on a source module added without a subpath entry", () => {
    regenerate();
    writeFile(join(root, "packages", "helpers", "src", "features", "analytics.ts"), "export {};\n");

    const result = run("--check");

    assert.equal(result.status, 1);
    assert.match(result.stderr, MISSING_ANALYTICS);

    rmSync(join(root, "packages", "helpers", "src", "features", "analytics.ts"));
  });
});
