import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * @param {string} dir
 * @param {string} [prefix]
 * @param {string[]} [acc]
 * @returns {string[]}
 */
export function walkJson(dir, prefix = "", acc = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walkJson(full, rel, acc);
    } else if (entry.name.endsWith(".json")) {
      acc.push(rel.replaceAll("\\", "/"));
    }
  }
  return acc;
}

/**
 * @param {unknown} node
 * @param {string} prefix
 * @param {Map<string, string>} found
 */
export function collectLeaves(node, prefix, found) {
  if (typeof node === "string") {
    found.set(prefix, node);
    return;
  }
  if (node !== null && typeof node === "object") {
    for (const [key, child] of Object.entries(node)) {
      collectLeaves(child, prefix ? `${prefix}.${key}` : key, found);
    }
  }
}

/**
 * @param {string} localesRoot
 * @param {string} locale
 * @param {Set<string>} englishOnly
 * @returns {Map<string, string>}
 */
export function loadLocaleLeaves(localesRoot, locale, englishOnly) {
  const dir = join(localesRoot, locale);
  const leaves = new Map();
  for (const file of walkJson(dir)) {
    if (englishOnly.has(file)) {
      continue;
    }
    const json = JSON.parse(readFileSync(join(dir, file), "utf8"));
    const fileLeaves = new Map();
    collectLeaves(json, "", fileLeaves);
    for (const [key, value] of fileLeaves) {
      leaves.set(`${file}::${key}`, value);
    }
  }
  return leaves;
}

/**
 * @param {string} allowlistPath
 * @returns {{ values: Set<string>, byLocale: Record<string, Set<string>> }}
 */
export function readAllowlist(allowlistPath) {
  const json = JSON.parse(readFileSync(allowlistPath, "utf8"));
  return {
    byLocale: Object.fromEntries(
      Object.entries(json.byLocale ?? {}).map(([locale, values]) => [locale, new Set(values)]),
    ),
    values: new Set(json.values ?? []),
  };
}
