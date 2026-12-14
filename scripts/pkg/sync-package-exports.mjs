/**
 * Regenerates compiled-package exports in package.json files.
 * types → src (editor IntelliSense); import/node/default → dist (Node + bundlers).
 * Scans src/ for directory barrels (index.ts/tsx) and adds explicit subpath entries.
 *
 * Run after adding new public subpaths: pnpm run sync-exports
 */
import { readdir, readFile, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { writeFormattedJson } from "./write-formatted-json.mjs";

const TSX_RE_2 = /\.tsx?$/;
// Tests and fixtures are not public API. The build excludes them from `dist` too.
const TEST_FILE_RE = /\.test\.tsx?$/;
const FIXTURES_DIR = "__fixtures__";
const SRC_RE = /^\.\/src\//;
const TSX_RE = /\.tsx$/;
const TS_RE = /\.ts$/;
const PACKAGE_JSON_RE = /package\.json$/;

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

const HASH_IMPORTS = {
  "#*": [
    "./dist/*",
    "./dist/*.js",
    "./dist/*/index.js",
    "./src/*",
    "./src/*.ts",
    "./src/*.tsx",
    "./src/*/index.ts",
    "./src/*/index.tsx",
  ],
};

const COMPILED_ENTRY = (srcPath, distPath) => ({
  default: distPath,
  import: distPath,
  node: distPath,
  types: srcPath,
});

function applyExtraExports(exports, config) {
  if (!config.extraExports) {
    return exports;
  }
  for (const [subpath, paths] of Object.entries(config.extraExports)) {
    exports[subpath] = paths.types
      ? COMPILED_ENTRY(paths.types, paths.default)
      : { default: paths.default };
  }
  return exports;
}

const PACKAGE_CONFIGS = {
  "packages/branding/package.json": { srcDir: "src" },
  // Only the listed barrels are public. Internal modules stay unexported.
  // The IIFE is not a TypeScript barrel. The Tauri app resolves it through this export.
  "packages/connectors/package.json": {
    extraExports: {
      "./linkedin.iife.js": {
        default: "./dist/linkedin.iife.js",
      },
    },
    publicBarrels: ["./instagram", "./linkedin"],
    srcDir: "src",
  },
  "packages/emails/package.json": { srcDir: "src" },
  "packages/helpers/package.json": { srcDir: "src" },
  "packages/mantine-next/package.json": { srcDir: "src" },
  "packages/schemas/package.json": {
    extraExports: {
      "./locale/supported-locales.json": {
        default: "./dist/locale/supported-locales.json",
      },
    },
    // Dev-only modules the build excludes. Exporting them would point at a missing dist file.
    privateModules: ["./contracts.assertions"],
    srcDir: "src",
  },
  "packages/translations/package.json": { jsonWildcard: true, srcDir: "src" },
  "packages/vcard/package.json": { srcDir: "src" },
};

async function collectModuleSubpaths(srcDir) {
  const modules = new Set();
  const srcRoot = join(root, srcDir);

  async function walk(dir, prefix = "") {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== FIXTURES_DIR) {
          await walk(full, rel);
        }
        continue;
      }
      if (!TSX_RE_2.test(entry.name) || TEST_FILE_RE.test(entry.name)) {
        continue;
      }
      if (entry.name === "index.ts" || entry.name === "index.tsx") {
        continue;
      }
      const subpath = `./${rel.replace(/\\/g, "/").replace(TSX_RE_2, "")}`;
      modules.add(subpath);
    }
  }

  await walk(srcRoot);
  return [...modules].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

async function collectBarrelSubpaths(srcDir) {
  const barrels = new Set();
  const srcRoot = join(root, srcDir);

  async function walk(dir, prefix = "") {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name === FIXTURES_DIR) {
        continue;
      }
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = join(dir, entry.name);
      const children = await readdir(full);
      if (children.includes("index.ts") || children.includes("index.tsx")) {
        barrels.add(`./${rel.replace(/\\/g, "/")}`);
      }
      await walk(full, rel);
    }
  }

  await walk(srcRoot);
  return [...barrels].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function tsToDist(srcPath) {
  return srcPath.replace(SRC_RE, "./dist/").replace(TSX_RE, ".js").replace(TS_RE, ".js");
}

async function buildExports(pkgRel, config) {
  const pkgDir = dirname(join(root, pkgRel));
  const _srcRoot = join(pkgDir, config.srcDir);
  if (config.publicBarrels) {
    return applyExtraExports(
      Object.fromEntries(
        config.publicBarrels.map((subpath) => [
          subpath,
          COMPILED_ENTRY(`./src${subpath.slice(1)}/index.ts`, `./dist${subpath.slice(1)}/index.js`),
        ]),
      ),
      config,
    );
  }
  const exports = {
    ".": COMPILED_ENTRY("./src/index.ts", "./dist/index.js"),
    "./*": COMPILED_ENTRY("./src/*.ts", "./dist/*.js"),
  };

  const srcDirRel = pkgRel.replace(PACKAGE_JSON_RE, config.srcDir);
  const barrels = await collectBarrelSubpaths(srcDirRel);
  for (const subpath of barrels) {
    const _indexTs = `${subpath}/index.ts`;
    const _indexTsx = `${subpath}/index.tsx`;
    let srcPath = `./src${subpath.slice(1)}/index.ts`;
    try {
      await stat(join(pkgDir, "src", subpath.slice(2), "index.tsx"));
      srcPath = `./src${subpath.slice(1)}/index.tsx`;
    } catch {
      // use index.ts
    }
    exports[subpath] = COMPILED_ENTRY(srcPath, tsToDist(srcPath));
  }

  const privateModules = new Set(config.privateModules ?? []);
  const modules = await collectModuleSubpaths(srcDirRel);
  for (const subpath of modules) {
    if (privateModules.has(subpath)) {
      continue;
    }
    const base = subpath.slice(2);
    let srcPath = `./src/${base}.ts`;
    try {
      await stat(join(pkgDir, "src", `${base}.tsx`));
      srcPath = `./src/${base}.tsx`;
    } catch {
      // use .ts
    }
    exports[subpath] = COMPILED_ENTRY(srcPath, tsToDist(srcPath));
  }

  applyExtraExports(exports, config);

  if (config.jsonWildcard) {
    exports["./*.json"] = { default: "./dist/*.json" };
  }

  if (pkgRel === "packages/branding/package.json") {
    exports["./icon-generator"] = {
      default: "./scripts/generate-icons.ts",
      types: "./scripts/icon-generator.d.ts",
    };
  }

  if (pkgRel === "packages/mantine-next/package.json") {
    exports["./styles"] = {
      default: "./src/styles.css",
      style: "./src/styles.css",
      types: "./src/styles.d.ts",
    };
  }

  return exports;
}

for (const [relPath, config] of Object.entries(PACKAGE_CONFIGS)) {
  const pkgPath = join(root, relPath);
  const pkg = JSON.parse(await readFile(pkgPath, "utf8"));
  pkg.exports = await buildExports(relPath, config);
  pkg.imports = HASH_IMPORTS;
  if (config.publicBarrels) {
    delete pkg.main;
    delete pkg.types;
  } else {
    pkg.main = "./dist/index.js";
    pkg.types = "./src/index.ts";
  }
  writeFormattedJson(pkgPath, pkg, { cwd: root });
  console.log(`Updated ${relPath}`);
}
