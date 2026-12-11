/**
 * Guard: every runtime import in workspace package source is a dependency the package declares.
 *
 * Workspace packages are plain symlinks (no pnpm injection), and the API image installs
 * production dependencies only (`pnpm install --prod`, see apps/api/Dockerfile). A package that
 * imports a module listed only in `devDependencies` works in the workspace, where dev
 * dependencies are installed, and fails in the image with ERR_MODULE_NOT_FOUND. `@bondery/emails`
 * shipped that way: its source imports `react` only as `import type`, so Biome's
 * `noUndeclaredDependencies` saw nothing, but tsc emits `react/jsx-runtime` for every `.tsx`
 * module.
 *
 * Rules, for every non-test `.ts` and `.tsx` file under `packages/<name>/src`:
 * - A value import, side-effect import, re-export or dynamic import of a bare specifier names a
 *   package in `dependencies`. `import type` and `export type` are erased, so they are free.
 * - A `.tsx` module imports `react` (the `react/jsx-runtime` tsc writes).
 * - Packages the API loads at runtime (its workspace `dependencies`, followed transitively) accept
 *   `dependencies` only: a production install does not add a workspace package's peers. Other
 *   packages are bundled by an app and also accept `peerDependencies`.
 *
 * Usage: node scripts/check/check-package-imports.mjs   (pnpm run check:package-imports)
 *        node scripts/check/check-package-imports.mjs --root <dir>   (tests)
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { createCheck } from "./check-report.mjs";

const SOURCE_FILE_RE = /\.tsx?$/u;
const DECLARATION_FILE_RE = /\.d\.ts$/u;
const TEST_FILE_RE = /(?:\.(?:test|fixtures)\.tsx?$|[\\/](?:test|__tests__)[\\/])/u;
const TSX_FILE_RE = /\.tsx$/u;

/** `import x from "s"`, `import { a } from "s"`, `export { a } from "s"`, `export * from "s"`. */
const FROM_CLAUSE_RE =
  /^[ \t]*(?<keyword>import|export)\s+(?<clause>[^;]*?)\s*from\s*["'](?<specifier>[^"']+)["']/gmu;
/** `import "s"`: a side-effect import. */
const SIDE_EFFECT_RE = /^[ \t]*import\s*["'](?<specifier>[^"']+)["']/gmu;
/** `import("s")`. */
const DYNAMIC_RE = /\bimport\s*\(\s*["'](?<specifier>[^"']+)["']\s*\)/gu;
const TYPE_ONLY_CLAUSE_RE = /^type\s/u;

const BUILTINS = new Set(builtinModules);
const JSX_RUNTIME_PACKAGE = "react";

/** The package a bare specifier loads, or null for relative, `#`, builtin and URL specifiers. */
function packageNameOf(specifier) {
  if (specifier.startsWith(".") || specifier.startsWith("#") || specifier.startsWith("/")) {
    return null;
  }
  if (specifier.startsWith("node:") || specifier.includes(":")) {
    return null;
  }
  const segments = specifier.split("/");
  const name = specifier.startsWith("@") ? segments.slice(0, 2).join("/") : segments[0];
  return BUILTINS.has(name) ? null : name;
}

/**
 * Package names a module loads at run time. Type-only imports and re-exports are left out,
 * because tsc erases them. With `verbatimModuleSyntax`, `import { type A } from "s"` keeps an
 * empty `import {} from "s"`, so it counts.
 */
function runtimeImports(code, isTsx) {
  const names = new Set();
  const add = (specifier) => {
    const name = packageNameOf(specifier);
    if (name) {
      names.add(name);
    }
  };
  for (const match of code.matchAll(FROM_CLAUSE_RE)) {
    if (!TYPE_ONLY_CLAUSE_RE.test(match.groups.clause)) {
      add(match.groups.specifier);
    }
  }
  for (const pattern of [SIDE_EFFECT_RE, DYNAMIC_RE]) {
    for (const match of code.matchAll(pattern)) {
      add(match.groups.specifier);
    }
  }
  if (isTsx) {
    names.add(JSX_RUNTIME_PACKAGE);
  }
  return names;
}

/** The manifest fields this check reads. */
function readManifest(dir) {
  const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  return {
    dependencies: manifest.dependencies ?? {},
    name: String(manifest.name ?? ""),
    peerDependencies: manifest.peerDependencies ?? {},
  };
}

function collectSourceFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (
      SOURCE_FILE_RE.test(entry.name) &&
      !DECLARATION_FILE_RE.test(entry.name) &&
      !TEST_FILE_RE.test(fullPath)
    ) {
      files.push(fullPath);
    }
  }
  return files;
}

/** Workspace packages the API loads at run time: its `dependencies`, followed transitively. */
function apiRuntimePackages(root, packageDirsByName) {
  const seen = new Set();
  const queue = Object.keys(readManifest(join(root, "apps", "api")).dependencies);
  while (queue.length > 0) {
    const name = queue.shift();
    const dir = packageDirsByName.get(name);
    if (!dir || seen.has(name)) {
      continue;
    }
    seen.add(name);
    queue.push(...Object.keys(readManifest(dir).dependencies));
  }
  return seen;
}

/** @returns {string[]} One message per undeclared runtime import. */
function findViolations(root) {
  const packagesRoot = join(root, "packages");
  const packageDirsByName = new Map();
  for (const entry of readdirSync(packagesRoot, { withFileTypes: true })) {
    const dir = join(packagesRoot, entry.name);
    if (entry.isDirectory() && existsSync(join(dir, "package.json"))) {
      packageDirsByName.set(readManifest(dir).name, dir);
    }
  }
  const apiRuntime = apiRuntimePackages(root, packageDirsByName);

  const violations = [];
  for (const [name, dir] of packageDirsByName) {
    const srcDir = join(dir, "src");
    if (!existsSync(srcDir)) {
      continue;
    }
    const manifest = readManifest(dir);
    const loadedByApi = apiRuntime.has(name);
    const allowed = new Set([
      name,
      ...Object.keys(manifest.dependencies),
      ...(loadedByApi ? [] : Object.keys(manifest.peerDependencies)),
    ]);
    const field = loadedByApi ? '"dependencies"' : '"dependencies" or "peerDependencies"';
    const manifestPath = relative(root, join(dir, "package.json")).replaceAll("\\", "/");

    for (const file of collectSourceFiles(srcDir)) {
      const code = readFileSync(file, "utf8");
      for (const imported of runtimeImports(code, TSX_FILE_RE.test(file))) {
        if (!allowed.has(imported)) {
          const filePath = relative(root, file).replaceAll("\\", "/");
          const reason = loadedByApi
            ? "The API image installs production dependencies only"
            : "The package does not declare it";
          violations.push(
            `${filePath} imports "${imported}" at run time, but ${manifestPath} does not list it in ${field}. ${reason}. Add "${imported}" to ${field} in ${manifestPath}.`,
          );
        }
      }
    }
  }
  return violations;
}

function main() {
  const rootArgIndex = process.argv.indexOf("--root");
  const root =
    rootArgIndex === -1
      ? join(fileURLToPath(new URL(".", import.meta.url)), "../..")
      : resolve(process.argv[rootArgIndex + 1]);
  const check = createCheck("check-package-imports");
  for (const violation of findViolations(root)) {
    check.add(violation);
  }
  check.ok();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

export { findViolations, packageNameOf, runtimeImports };
