/**
 * Write JSON Schema for every public contract in `@bondery/schemas/bridge`.
 *
 * `bridge-core` generates Rust types from `apps/bridge/src-tauri/schemas`.
 * Run `pnpm run check:bridge-schemas` after a contract change and keep the files.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SCHEMA_SUFFIX = /Schema$/u;
const CAMEL_BOUNDARY = /(?<head>[a-z0-9])(?<tail>[A-Z])/gu;
const ACRONYM_BOUNDARY = /(?<acronym>[A-Z]+)(?<word>[A-Z][a-z])/gu;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
const schemaPackage = join(repoRoot, "packages/schemas");
const outDir = join(repoRoot, "apps/bridge/src-tauri/schemas");
const requireFromSchemas = createRequire(join(schemaPackage, "package.json"));
const { z } = requireFromSchemas("zod");

const bridge = await import(pathToFileURL(join(schemaPackage, "dist/bridge/index.js")).href);

/**
 * @param {string} exportName
 * @returns {string}
 */
function kebabSchemaName(exportName) {
  const base = exportName.replace(SCHEMA_SUFFIX, "");
  return base
    .replace(CAMEL_BOUNDARY, "$<head>-$<tail>")
    .replace(ACRONYM_BOUNDARY, "$<acronym>-$<word>")
    .toLowerCase();
}

/**
 * @param {string} kebab
 * @returns {string}
 */
function pascalFromKebab(kebab) {
  return kebab
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

/**
 * @param {unknown} value
 * @returns {unknown}
 */
function stable(value) {
  if (Array.isArray(value)) {
    return value.map((item) => stable(item));
  }
  if (value !== null && typeof value === "object") {
    /** @type {Record<string, unknown>} */
    const sorted = {};
    for (const key of Object.keys(value).sort((left, right) => left.localeCompare(right))) {
      sorted[key] = stable(/** @type {Record<string, unknown>} */ (value)[key]);
    }
    return sorted;
  }
  return value;
}

const contracts = Object.entries(bridge)
  .filter((entry) => entry[0].endsWith("Schema") && entry[1] instanceof z.ZodType)
  .sort((left, right) => left[0].localeCompare(right[0]));

if (contracts.length === 0) {
  console.error(
    "export-bridge-json-schema: found no Zod schemas. Build `@bondery/schemas` and check `packages/schemas/src/bridge/index.ts`.",
  );
  process.exitCode = 1;
} else {
  mkdirSync(outDir, { recursive: true });
  /** @type {Set<string>} */
  const written = new Set();

  for (const [exportName, schema] of contracts) {
    const kebab = kebabSchemaName(exportName);
    const fileName = `${kebab}.json`;
    const jsonSchema = z.toJSONSchema(schema, {
      io: "output",
      reused: "inline",
      target: "draft-07",
    });
    jsonSchema.$schema = "http://json-schema.org/draft-07/schema#";
    jsonSchema.title = pascalFromKebab(kebab);
    writeFileSync(join(outDir, fileName), `${JSON.stringify(stable(jsonSchema), null, 2)}\n`);
    written.add(fileName);
  }

  for (const name of readdirSync(outDir)) {
    if (name.endsWith(".json") && !written.has(name)) {
      rmSync(join(outDir, name));
    }
  }

  // On Windows `pnpm` is a `.cmd` file, which needs a shell. Every argument is a fixed string.
  const formatted = spawnSync(
    "pnpm",
    ["exec", "biome", "format", "--write", "apps/bridge/src-tauri/schemas"],
    { cwd: repoRoot, shell: process.platform === "win32", stdio: "inherit" },
  );
  if (formatted.status !== 0) {
    console.error("export-bridge-json-schema: biome format failed. Run `pnpm exec biome format`.");
    process.exitCode = formatted.status ?? 1;
  } else {
    console.log(`export-bridge-json-schema: wrote ${written.size} schema file(s)`);
  }
}
