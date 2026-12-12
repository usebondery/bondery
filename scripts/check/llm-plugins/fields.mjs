/** Field validators for the plugin manifests. Each one reports through the caller's check. */
import { lstatSync } from "node:fs";
import { resolve, sep } from "node:path";

/**
 * A manifest path must be a regular file inside the plugin folder.
 *
 * @param {{ add: (message: string) => void }} check
 */
export function checkBundleFile(check, label, field, value, dir) {
  if (typeof value !== "string" || !value.startsWith("./")) {
    check.add(
      `${label}: ${field} must be a "./" path inside the plugin (got ${JSON.stringify(value)})`,
    );
    return;
  }
  const abs = resolve(dir, value.slice(2));
  const prefix = `${resolve(dir)}${sep}`;
  if (!abs.startsWith(prefix)) {
    check.add(
      `${label}: ${field} leaves the plugin folder. Point ${field} at a file inside the plugin root.`,
    );
    return;
  }
  let info;
  try {
    info = lstatSync(abs);
  } catch {
    check.add(
      `${label}: ${field} ${value} does not exist in the bundle. Add the file to the plugin, or correct the path in ${label}.`,
    );
  }
  if (info && !info.isFile()) {
    check.add(
      `${label}: ${field} ${value} is not a regular file. Replace the directory or symlink with a regular file.`,
    );
  }
}

/**
 * Each listed field that is set must be a full https:// URL.
 *
 * @param {{ add: (message: string) => void }} check
 */
export function checkHttpsFields(check, label, record, fields) {
  for (const field of fields) {
    const value = record[field];
    if (value === undefined) {
      continue;
    }
    let parsed;
    try {
      parsed = new URL(String(value));
    } catch {
      check.add(
        `${label}: ${field} is not a URL (got ${JSON.stringify(value)}). Set ${field} to a full https:// URL.`,
      );
      continue;
    }
    if (parsed.protocol !== "https:") {
      check.add(`${label}: ${field} must use https:// (got ${JSON.stringify(value)})`);
    }
  }
}
