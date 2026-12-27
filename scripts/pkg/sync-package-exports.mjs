/**
 * Regenerates compiled-package exports and imports in package.json files.
 * types → src (editor IntelliSense); import/node/default → dist (Node + bundlers);
 * the source conditions (`@bondery/source`, `development`) → src, so dev runs from source.
 * Scans src/ for directory barrels (index.ts/tsx) and adds explicit subpath entries.
 * `imports` maps the package's own `#` specifiers the same way (see buildHashImports).
 * Decision record: docs/adr/0039-workspace-packages-source-in-dev.mdx.
 *
 * Run after adding new public subpaths: pnpm run sync-exports
 *
 * `--check` writes nothing and exits 1 when running the generator would change any
 * package.json. `tsc` cannot catch that drift: every export's `types` condition points at
 * `src/`, so a missing subpath type-checks and then fails at runtime with
 * ERR_MODULE_NOT_FOUND, when Node resolves the `dist/` side. `pnpm run check:package-exports`
 * runs it.
 *
 * `--root <dir>` points the script at another tree. The script's own test uses it.
 */
import { readdir, readFile, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { writeFormattedJson } from "./write-formatted-json.mjs";

const TSX_RE_2 = /\.tsx?$/u;
const SRC_RE = /^\.\/src\//u;
const TSX_RE = /\.tsx$/u;
const TS_RE = /\.ts$/u;
const PACKAGE_JSON_RE = /package\.json$/u;

const rootArgIndex = process.argv.indexOf("--root");
const root =
  rootArgIndex === -1
    ? join(dirname(fileURLToPath(import.meta.url)), "../..")
    : resolve(process.argv[rootArgIndex + 1]);
const isCheckMode = process.argv.includes("--check");

/**
 * Conditions that point an entry at TypeScript source. They must precede `default`.
 * - `@bondery/source`: opt-in for Node and tsx (`--conditions=@bondery/source`) and Vite.
 * - `development`: Turbopack sets it in `next dev` only, never in `next build`. Next 16 has
 *   no option for custom resolve conditions, so this mirror is how `next dev` reads source.
 * Production builds and `node dist/...` set neither, so they resolve `default` → dist.
 */
const SOURCE_CONDITIONS = ["@bondery/source", "development"];

const sourceTargets = (srcPath) =>
  Object.fromEntries(SOURCE_CONDITIONS.map((condition) => [condition, srcPath]));

/**
 * Package source imports its own modules only through `#` specifiers with NodeNext `.js`
 * extensions (`#boot/report.js`). Under a source condition each must land on the real
 * `.ts` or `.tsx` file, because Turbopack does not map `.js` to `.ts`. `#*.js` covers
 * `.ts`; every `.tsx` module gets an exact key, which wins over the pattern.
 * The Biome plugin `biome/plugins/use-package-hash-imports.grit` rejects relative imports.
 */
function buildHashImports(tsxModules) {
  const imports = {
    "#*.js": {
      ...sourceTargets("./src/*.ts"),
      default: ["./dist/*.js", "./src/*.ts"],
    },
  };
  for (const base of tsxModules) {
    imports[`#${base}.js`] = {
      ...sourceTargets(`./src/${base}.tsx`),
      default: [`./dist/${base}.js`, `./src/${base}.tsx`],
    };
  }
  return imports;
}

const COMPILED_ENTRY = (srcPath, distPath) => ({
  ...sourceTargets(srcPath),
  default: distPath,
  import: distPath,
  node: distPath,
  types: srcPath,
});

/**
 * `explicitExports` lists the only public modules (by path under src, without extension)
 * instead of exporting every module. `@bondery/db` uses it: its `src/generated` Prisma
 * client must stay internal.
 */
const PACKAGE_CONFIGS = {
  "packages/branding/package.json": {
    extraExports: {
      "./fonts/Lexend.woff2": {
        default: "./src/assets/fonts/Lexend.woff2",
        source: "./src/assets/fonts/Lexend.woff2",
      },
    },
    srcDir: "src",
  },
  "packages/db/package.json": {
    explicitExports: { ".": "index", "./client": "client", "./release-migrate": "release-migrate" },
    srcDir: "src",
  },
  "packages/emails/package.json": { srcDir: "src" },
  "packages/helpers/package.json": { srcDir: "src" },
  "packages/mantine-next/package.json": { srcDir: "src" },
  "packages/schemas/package.json": {
    extraExports: {
      "./locale/supported-locales.json": {
        default: "./dist/locale/supported-locales.json",
        source: "./locale/supported-locales.json",
      },
    },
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
        await walk(full, rel);
        continue;
      }
      if (!TSX_RE_2.test(entry.name)) {
        continue;
      }
      if (entry.name === "index.ts" || entry.name === "index.tsx") {
        continue;
      }
      const subpath = `./${rel.replace(/\\/gu, "/").replace(TSX_RE_2, "")}`;
      modules.add(subpath);
    }
  }

  await walk(srcRoot);
  return [...modules].sort((a, b) => Number(a > b) - Number(a < b));
}

async function collectBarrelSubpaths(srcDir) {
  const barrels = new Set();
  const srcRoot = join(root, srcDir);

  async function walk(dir, prefix = "") {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue;
      }
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = join(dir, entry.name);
      const children = await readdir(full);
      if (children.includes("index.ts") || children.includes("index.tsx")) {
        barrels.add(`./${rel.replace(/\\/gu, "/")}`);
      }
      await walk(full, rel);
    }
  }

  await walk(srcRoot);
  return [...barrels].sort((a, b) => Number(a > b) - Number(a < b));
}

/** Every `.tsx` module under src, as a path without extension (`templates/account/WelcomeEmail`). */
async function collectTsxModules(srcDir) {
  const modules = [];
  const srcRoot = join(root, srcDir);

  async function walk(dir, prefix = "") {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        await walk(join(dir, entry.name), rel);
      } else if (TSX_RE.test(entry.name)) {
        modules.push(rel.replace(TSX_RE, ""));
      }
    }
  }

  await walk(srcRoot);
  return modules.sort(byName);
}

function tsToDist(srcPath) {
  return srcPath.replace(SRC_RE, "./dist/").replace(TSX_RE, ".js").replace(TS_RE, ".js");
}

function buildExplicitExports(explicitExports) {
  return Object.fromEntries(
    Object.entries(explicitExports).map(([subpath, modulePath]) => [
      subpath,
      COMPILED_ENTRY(`./src/${modulePath}.ts`, `./dist/${modulePath}.js`),
    ]),
  );
}

async function buildExports(pkgRel, config) {
  if (config.explicitExports) {
    return buildExplicitExports(config.explicitExports);
  }
  const pkgDir = dirname(join(root, pkgRel));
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

  const modules = await collectModuleSubpaths(srcDirRel);
  for (const subpath of modules) {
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

  if (config.extraExports) {
    for (const [subpath, paths] of Object.entries(config.extraExports)) {
      exports[subpath] = paths.types
        ? COMPILED_ENTRY(paths.types, paths.default)
        : { ...sourceTargets(paths.source), default: paths.default };
    }
  }

  if (config.jsonWildcard) {
    exports["./*.json"] = { ...sourceTargets("./src/*.json"), default: "./dist/*.json" };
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

/** The package.json fields this script owns. Everything else in the file is left alone. */
const GENERATED_FIELDS = ["exports", "imports", "main", "types"];

const SCALAR_FIELDS = GENERATED_FIELDS.filter((name) => name !== "exports");

const byName = (left, right) => Number(left > right) - Number(left < right);

/** Sorts object keys at every depth, so key order (which Biome owns) does not count as drift. */
function canonical(value) {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort(byName)
        .map((key) => [key, canonical(value[key])]),
    );
  }
  return value;
}

const sameValue = (left, right) =>
  JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));

/** One line per difference between the generated package.json fields and the committed ones. */
function describeDrift(committed, generated) {
  const lines = [];
  const committedExports = committed.exports ?? {};
  for (const subpath of Object.keys(generated.exports).sort(byName)) {
    if (!(subpath in committedExports)) {
      lines.push(`missing export "${subpath}"`);
    } else if (!sameValue(committedExports[subpath], generated.exports[subpath])) {
      lines.push(`export "${subpath}" differs from the generated entry`);
    }
  }
  for (const subpath of Object.keys(committedExports).sort(byName)) {
    if (!(subpath in generated.exports)) {
      lines.push(`stale export "${subpath}" (no source module matches it)`);
    }
  }
  for (const field of SCALAR_FIELDS) {
    if (!sameValue(committed[field], generated[field])) {
      lines.push(`field "${field}" differs from the generated value`);
    }
  }
  return lines;
}

const drifted = [];

for (const [relPath, config] of Object.entries(PACKAGE_CONFIGS)) {
  const pkgPath = join(root, relPath);
  const pkg = JSON.parse(await readFile(pkgPath, "utf8"));
  const generated = {
    exports: await buildExports(relPath, config),
    imports: buildHashImports(
      await collectTsxModules(relPath.replace(PACKAGE_JSON_RE, config.srcDir)),
    ),
    main: "./dist/index.js",
    types: "./src/index.ts",
  };

  if (isCheckMode) {
    const lines = describeDrift(pkg, generated);
    if (lines.length > 0) {
      drifted.push({ lines, relPath });
    }
    continue;
  }

  writeFormattedJson(pkgPath, { ...pkg, ...generated }, { cwd: root });
  console.log(`Updated ${relPath}`);
}

if (isCheckMode) {
  if (drifted.length > 0) {
    const describePackage = ({ lines, relPath }) =>
      [`  ${relPath}`, ...lines.map((line) => `    - ${line}`)].join("\n");
    const report = drifted.map(describePackage).join("\n");
    console.error(
      `check:package-exports: the exports map no longer matches the source tree.\n${report}\n\n` +
        "tsc does not see this: each export's types condition points at src/, so only runtime\n" +
        "resolution of dist/ breaks (ERR_MODULE_NOT_FOUND).\n" +
        "Fix: pnpm run sync-exports, then rebuild the package (pnpm --filter <package> run compile).",
    );
    process.exitCode = 1;
  } else {
    console.log(`check:package-exports: ${Object.keys(PACKAGE_CONFIGS).length} package(s) in sync`);
  }
}
