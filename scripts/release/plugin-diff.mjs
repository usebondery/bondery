#!/usr/bin/env node
/**
 * Did a plugin folder change between two git refs? Ignores the manifest `version`, which moves on
 * every release and must not count as a content change.
 *
 * Usage:
 *   node scripts/release/plugin-diff.mjs --host claude|openai --base <ref> --head <ref>
 *        [--allow-missing-base]
 *   node scripts/release/plugin-diff.mjs --previous-production-tag <vX.Y.Z>
 *
 * Compare mode prints `changed=true` or `changed=false` on stdout, so a workflow can append the
 * line to `$GITHUB_OUTPUT`. A short summary of what differs goes to stderr. A base ref that does
 * not hold the plugin folder counts as changed. A base ref that does not exist is an error,
 * unless `--allow-missing-base` is set, which treats it as changed too (the first publish).
 * A head ref without the folder is always an error.
 *
 * Tag mode prints the highest production tag `vX.Y.Z` (no `-rc.`) that is strictly lower than the
 * given tag by semver order, or nothing when there is none.
 */
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Plugin folder and manifest path per host. */
const HOSTS = {
  claude: { dir: "llm-plugins/claude", manifest: ".claude-plugin/plugin.json" },
  openai: { dir: "llm-plugins/openai", manifest: "plugin.json" },
};

const PRODUCTION_TAG_RE = /^v(?<major>\d+)\.(?<minor>\d+)\.(?<patch>\d+)$/u;
const LINE_BREAK_RE = /\r?\n/u;
const TAB = "\t";
const GIT_BUFFER_BYTES = 256 * 1024 * 1024;

function git(args, cwd) {
  return execFileSync("git", args, {
    cwd,
    maxBuffer: GIT_BUFFER_BYTES,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function refExists(ref, cwd) {
  try {
    git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], cwd);
    return true;
  } catch {
    return false;
  }
}

/**
 * The files of `dir` at `ref`, keyed by path relative to `dir`. Null when `ref` has no such
 * folder. Throws when `ref` does not exist.
 *
 * @param {string} ref
 * @param {string} dir
 * @param {string} cwd
 * @returns {Map<string, Buffer> | null}
 */
function readTreeAtRef(ref, dir, cwd) {
  if (!refExists(ref, cwd)) {
    throw new Error(`Git ref ${ref} does not exist.`);
  }
  const listing = git(["ls-tree", "-r", "-z", ref, "--", dir], cwd).toString("utf8");
  const files = new Map();
  for (const record of listing.split("\0")) {
    if (record === "") {
      continue;
    }
    const tab = record.indexOf(TAB);
    const [, type, sha] = record.slice(0, tab).split(" ");
    if (type !== "blob") {
      continue;
    }
    files.set(record.slice(tab + 1).slice(dir.length + 1), git(["cat-file", "blob", sha], cwd));
  }
  return files.size > 0 ? files : null;
}

/** The manifest bytes with `version` fixed, so a version-only bump compares equal. */
function normalizeManifest(buffer) {
  const manifest = JSON.parse(buffer.toString("utf8"));
  manifest.version = "0.0.0";
  return Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, "utf8");
}

/**
 * Compare two plugin trees. The manifest compares without its `version`.
 *
 * @param {Map<string, Buffer> | null} base
 * @param {Map<string, Buffer>} head
 * @param {string} manifestRel
 * @returns {{ changed: boolean, summary: string[] }}
 */
function diffPluginTrees(base, head, manifestRel) {
  if (base === null) {
    return { changed: true, summary: ["The base ref has no plugin folder. Everything is new."] };
  }
  const summary = [];
  const same = (name, left, right) =>
    name === manifestRel
      ? normalizeManifest(left).equals(normalizeManifest(right))
      : left.equals(right);
  for (const [name, body] of head) {
    const before = base.get(name);
    if (before === undefined) {
      summary.push(`added ${name}`);
    } else if (!same(name, before, body)) {
      summary.push(`modified ${name}`);
    }
  }
  for (const name of base.keys()) {
    if (!head.has(name)) {
      summary.push(`removed ${name}`);
    }
  }
  const changed = summary.length > 0;
  const versionOnly =
    !changed &&
    base.has(manifestRel) &&
    head.has(manifestRel) &&
    !base.get(manifestRel).equals(head.get(manifestRel));
  if (versionOnly) {
    summary.push(`${manifestRel}: only the version differs. That is not a content change.`);
  }
  return { changed, summary };
}

/**
 * Compare `llm-plugins/<host>` between two refs.
 *
 * @param {{ host: "claude" | "openai", base: string, head: string, allowMissingBase?: boolean,
 *   cwd?: string }} options
 */
function comparePluginRefs({ host, base, head, allowMissingBase = false, cwd = process.cwd() }) {
  const target = HOSTS[host];
  if (!target) {
    throw new Error(`Unknown host ${host}. Use claude or openai.`);
  }
  const headTree = readTreeAtRef(head, target.dir, cwd);
  if (headTree === null) {
    throw new Error(`${target.dir} is not in ${head}.`);
  }
  const baseExists = refExists(base, cwd);
  if (!baseExists && !allowMissingBase) {
    throw new Error(
      `Git ref ${base} does not exist. Pass --allow-missing-base for a first publish.`,
    );
  }
  if (!baseExists) {
    return { changed: true, summary: [`The base ref ${base} does not exist. Everything is new.`] };
  }
  return diffPluginTrees(readTreeAtRef(base, target.dir, cwd), headTree, target.manifest);
}

function parseProductionTag(tag) {
  const match = PRODUCTION_TAG_RE.exec(tag);
  return match
    ? [Number(match.groups.major), Number(match.groups.minor), Number(match.groups.patch)]
    : null;
}

function compareVersions(left, right) {
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) {
      return left[index] - right[index];
    }
  }
  return 0;
}

/**
 * The highest production tag strictly lower than `headTag`, by semver order, or null. Tags that
 * are not `vX.Y.Z`, such as release candidates, never count.
 *
 * @param {string} headTag
 * @param {string[]} tags
 * @returns {string | null}
 */
function previousProductionTag(headTag, tags) {
  const head = parseProductionTag(headTag);
  if (!head) {
    throw new Error(`${headTag} is not a production tag vX.Y.Z.`);
  }
  let best = null;
  for (const tag of tags) {
    const parsed = parseProductionTag(tag);
    if (!parsed || compareVersions(parsed, head) >= 0) {
      continue;
    }
    if (best === null || compareVersions(parsed, best.parsed) > 0) {
      best = { parsed, tag };
    }
  }
  return best?.tag ?? null;
}

const VALUE_FLAGS = ["--base", "--head", "--host", "--previous-production-tag"];

function readFlag(args, flag) {
  const at = args.indexOf(flag);
  if (at === -1) {
    return null;
  }
  const value = args[at + 1];
  if (value === undefined || value.startsWith("--")) {
    throw new Error(`${flag} needs a value.`);
  }
  return value;
}

function parseArgs(args) {
  for (const [index, arg] of args.entries()) {
    const isValue = index > 0 && VALUE_FLAGS.includes(args[index - 1] ?? "");
    if (!isValue && arg !== "--allow-missing-base" && !VALUE_FLAGS.includes(arg)) {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return {
    allowMissingBase: args.includes("--allow-missing-base"),
    base: readFlag(args, "--base"),
    head: readFlag(args, "--head"),
    host: readFlag(args, "--host"),
    previousProductionTag: readFlag(args, "--previous-production-tag"),
  };
}

function main() {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.previousProductionTag !== null) {
      const tags = git(["tag", "--list", "v*"], process.cwd())
        .toString("utf8")
        .split(LINE_BREAK_RE);
      const previous = previousProductionTag(options.previousProductionTag, tags);
      console.log(previous ?? "");
      return;
    }
    if (!options.host || !options.base || !options.head) {
      throw new Error("Pass --host, --base and --head, or --previous-production-tag.");
    }
    const { changed, summary } = comparePluginRefs(options);
    for (const line of summary) {
      console.error(line);
    }
    console.log(`changed=${changed}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  main();
}

export {
  comparePluginRefs,
  diffPluginTrees,
  HOSTS,
  normalizeManifest,
  previousProductionTag,
  readTreeAtRef,
};
