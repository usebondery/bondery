#!/usr/bin/env node
/**
 * Copies one workspace package's publishable files into a staging tree.
 *
 * Run from the package directory (for example through `pnpm -r exec`). It copies
 * `package.json` and every entry of the package.json `files` field to
 * `<stageRoot>/<path of the package relative to workspaceRoot>/`. The API image uses this
 * to ship the same files `pnpm deploy` packed, without injected workspace packages.
 *
 * Usage: node stage-package-files.mjs <workspaceRoot> <stageRoot>
 */
import { cpSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";

const [workspaceRootArg, stageRootArg] = process.argv.slice(2);
if (!workspaceRootArg || !stageRootArg) {
  throw new Error("Usage: node stage-package-files.mjs <workspaceRoot> <stageRoot>");
}

const packageDir = process.cwd();
const workspaceRoot = resolve(workspaceRootArg);
const relativeDir = relative(workspaceRoot, packageDir);
if (relativeDir.startsWith("..") || relativeDir === "") {
  throw new Error(`${packageDir} is not a package inside ${workspaceRoot}`);
}

const manifest = JSON.parse(readFileSync(join(packageDir, "package.json"), "utf8"));
if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
  throw new Error(`${manifest.name}: package.json has no "files" field; list its runtime files`);
}

const globCharacters = /[*?[\]{}!]/u;
const excludedNames = new Set(["node_modules", ".turbo", ".cache", "tsconfig.tsbuildinfo"]);
const targetDir = join(resolve(stageRootArg), relativeDir);
mkdirSync(targetDir, { recursive: true });
cpSync(join(packageDir, "package.json"), join(targetDir, "package.json"));

for (const entry of manifest.files) {
  if (globCharacters.test(entry)) {
    throw new Error(`${manifest.name}: "files" entry "${entry}" is a glob; list plain paths`);
  }
  const source = join(packageDir, entry);
  if (!existsSync(source)) {
    throw new Error(`${manifest.name}: "files" entry "${entry}" does not exist. Build first`);
  }
  const target = join(targetDir, entry);
  mkdirSync(dirname(target), { recursive: true });
  cpSync(source, target, {
    filter: (path) => !excludedNames.has(basename(path)),
    recursive: true,
  });
}

process.stdout.write(`staged ${manifest.name} -> ${relativeDir} (${manifest.files.join(", ")})\n`);
