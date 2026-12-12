/** Read, diff, and write the generated plugin folders, and pack a tree into a ZIP. */
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { createZip } from "./zip.mjs";

function resolveInside(dir, rel) {
  const segments = rel.split("/");
  if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
    throw new Error(`Refusing to write outside the plugin folder: ${rel}`);
  }
  return resolve(dir, rel);
}

function listFiles(dir) {
  if (!existsSync(dir)) {
    return [];
  }
  const out = [];
  const walk = (current) => {
    for (const entry of readdirSync(current)) {
      const abs = join(current, entry);
      const info = lstatSync(abs);
      if (info.isDirectory() && !info.isSymbolicLink()) {
        walk(abs);
        continue;
      }
      out.push(relative(dir, abs).split(sep).join("/"));
    }
  };
  walk(dir);
  return out.sort((a, b) => Number(a > b) - Number(a < b));
}

function removeEmptyDirs(dir) {
  for (const entry of readdirSync(dir)) {
    const abs = join(dir, entry);
    if (!lstatSync(abs).isDirectory()) {
      continue;
    }
    removeEmptyDirs(abs);
    if (readdirSync(abs).length === 0) {
      rmdirSync(abs);
    }
  }
}

/** Every file under `dir`, keyed by its `/` path relative to `dir`. */
export function readTree(dir) {
  return new Map(listFiles(dir).map((rel) => [rel, readFileSync(join(dir, rel))]));
}

export function diffTree(dir, files) {
  const diffs = [];
  const actual = new Set(listFiles(dir));
  for (const rel of actual) {
    if (!files.has(rel)) {
      diffs.push(`unexpected file ${rel}`);
    }
  }
  for (const [rel, body] of files) {
    if (!actual.has(rel)) {
      diffs.push(`missing file ${rel}`);
      continue;
    }
    if (!readFileSync(join(dir, rel)).equals(body)) {
      diffs.push(`content differs ${rel}`);
    }
  }
  return diffs;
}

export function writeTree(dir, files) {
  mkdirSync(dir, { recursive: true });
  for (const [rel, body] of files) {
    const abs = resolveInside(dir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  for (const rel of listFiles(dir)) {
    if (!files.has(rel)) {
      rmSync(resolveInside(dir, rel), { force: true });
    }
  }
  removeEmptyDirs(dir);
}

/**
 * Write `files` as a deterministic ZIP at `zipPath`, in memory, with no folder on disk. Returns
 * the bytes so the caller can hash them.
 *
 * @param {Map<string, Buffer | string>} files
 * @param {string} zipPath
 * @returns {Buffer}
 */
export function writeZip(files, zipPath) {
  const zip = createZip(files);
  mkdirSync(dirname(zipPath), { recursive: true });
  writeFileSync(zipPath, zip);
  return zip;
}
