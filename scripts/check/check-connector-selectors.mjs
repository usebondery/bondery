/**
 * Fail when a CSS selector string sits outside the connector selector registry.
 *
 * LinkedIn changes its markup without notice. When every selector lives in one file, each one has
 * an id and a kind (`stable`, `test-hook` or `risky`), and a drift report can name the selector
 * that stopped matching. A selector written inline in a parser has no id and no kind, so a break
 * is invisible until a user reports empty contacts.
 *
 * Each network folder (`src/linkedin`, `src/instagram`, ...) has exactly one registry, a file named
 * `selectors.ts` that may sit at any depth inside the folder. `src/shared` is not a network and has
 * no registry. Three rules apply:
 *
 * 0. A network folder holds exactly one `selectors.ts`.
 *
 * The next two apply to every `.ts` file under packages/connectors/src except the registries, tests
 * and fixtures:
 *
 * 1. A DOM query (`querySelector`, `querySelectorAll`, `closest`, `matches`) must not take a string
 *    or template literal. Pass a registry entry, such as `S.topcard.selector`.
 * 2. No string literal may contain an attribute selector (`[name*=...]`) or a selector function
 *    such as `:has(`. A selector held in a constant is still a selector.
 *
 * This is a script, not a Biome rule, because Biome cannot scope a rule to "every file except one".
 *
 * Usage: node scripts/check/check-connector-selectors.mjs
 *        (pnpm run check:connector-selectors)
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { createCheck } from "./check-report.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "../..");
const SCANNED_DIR = "packages/connectors/src";
const SHARED_DIR = "shared";
const REGISTRY_NAME = "selectors.ts";
const REGISTRY_HINT = `Move the selector into the network's ${REGISTRY_NAME} and use its entry, for example S.topcard.selector.`;

const SKIPPED_FILE = /(?:\.test\.ts|\.d\.ts)$|(?:^|\/)__fixtures__\//u;
const DOM_QUERY_BEFORE_LITERAL =
  /\.(?:querySelector|querySelectorAll|closest|matches)\s*(?:<[\w\s,.|&<>[\]"'-]+>)?\s*\(\s*$/u;
const ATTRIBUTE_SELECTOR = /\[[a-z][\w-]*\s*[*^$|~]?=/iu;
const SELECTOR_FUNCTION = /:(?:has|not|is|where|nth-child|nth-of-type)\(/u;
const REGEX_CAN_FOLLOW = /[(,=:[!&|?{};+\-*%<>~^]$/u;
const REGEX_CAN_FOLLOW_KEYWORD = /(?:^|[^\w$])(?:return|typeof|case|void|delete|in|of)\s*$/u;

/** Moves past a template literal that starts at `from`, including nested `${}` code. */
function skipTemplate(source, from) {
  let cursor = from + 1;
  while (cursor < source.length) {
    const char = source[cursor];
    if (char === "\\") {
      cursor += 2;
    } else if (char === "`") {
      return cursor + 1;
    } else if (char === "$" && source[cursor + 1] === "{") {
      cursor = skipBraces(source, cursor + 1);
    } else {
      cursor += 1;
    }
  }
  return cursor;
}

/** Moves past a `{ ... }` block that starts at `from`, honouring nested strings and templates. */
function skipBraces(source, from) {
  let depth = 0;
  let cursor = from;
  while (cursor < source.length) {
    const char = source[cursor];
    if (char === "`") {
      cursor = skipTemplate(source, cursor);
      continue;
    }
    if (char === '"' || char === "'") {
      cursor = skipQuoted(source, cursor);
      continue;
    }
    if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return cursor + 1;
      }
    }
    cursor += 1;
  }
  return cursor;
}

function skipQuoted(source, from) {
  const quote = source[from];
  let cursor = from + 1;
  while (cursor < source.length && source[cursor] !== quote && source[cursor] !== "\n") {
    cursor += source[cursor] === "\\" ? 2 : 1;
  }
  return cursor + 1;
}

function skipRegex(source, from) {
  let cursor = from + 1;
  let inClass = false;
  while (cursor < source.length && source[cursor] !== "\n") {
    const char = source[cursor];
    if (char === "\\") {
      cursor += 2;
      continue;
    }
    if (char === "[") {
      inClass = true;
    } else if (char === "]") {
      inClass = false;
    } else if (char === "/" && !inClass) {
      return cursor + 1;
    }
    cursor += 1;
  }
  return cursor;
}

/**
 * Splits TypeScript source into string and template literals, and a copy of the source where
 * comments and literal bodies are blanked. A small scanner is enough here: the TypeScript compiler
 * API is not available to scripts, and the repository's string and comment syntax is plain.
 *
 * @param {string} source
 * @returns {{ literals: { end: number, line: number, start: number, value: string }[], masked: string }}
 */
function scan(source) {
  const literals = [];
  const masked = source.split("");
  let line = 1;
  let index = 0;

  const blank = (from, to) => {
    for (let cursor = from; cursor < to; cursor += 1) {
      if (masked[cursor] !== "\n") {
        masked[cursor] = " ";
      }
    }
  };

  while (index < source.length) {
    const char = source[index];
    const next = source[index + 1];

    if (char === "\n") {
      line += 1;
      index += 1;
    } else if (char === "/" && next === "/") {
      const end = source.indexOf("\n", index);
      const stop = end === -1 ? source.length : end;
      blank(index, stop);
      index = stop;
    } else if (char === "/" && next === "*") {
      const end = source.indexOf("*/", index + 2);
      const stop = end === -1 ? source.length : end + 2;
      line += source.slice(index, stop).split("\n").length - 1;
      blank(index, stop);
      index = stop;
    } else if (char === '"' || char === "'" || char === "`") {
      const stop = char === "`" ? skipTemplate(source, index) : skipQuoted(source, index);
      literals.push({ end: stop, line, start: index, value: source.slice(index + 1, stop - 1) });
      blank(index + 1, stop - 1);
      line += source.slice(index, stop).split("\n").length - 1;
      index = stop;
    } else if (char === "/") {
      const before = masked.slice(0, index).join("").trimEnd();
      if (before === "" || REGEX_CAN_FOLLOW.test(before) || REGEX_CAN_FOLLOW_KEYWORD.test(before)) {
        const stop = skipRegex(source, index);
        blank(index + 1, stop - 1);
        index = stop;
      } else {
        index += 1;
      }
    } else {
      index += 1;
    }
  }

  return { literals, masked: masked.join("") };
}

/**
 * @param {string} source file text
 * @param {string} path repository-relative path, used in messages
 * @returns {string[]} one message per violation
 */
function findViolations(source, path) {
  const { literals, masked } = scan(source);
  const violations = [];
  for (const literal of literals) {
    const before = masked.slice(Math.max(0, literal.start - 120), literal.start);
    if (DOM_QUERY_BEFORE_LITERAL.test(before)) {
      violations.push(
        `${path}:${literal.line} passes a string literal to a DOM query (${literal.value.trim().slice(0, 60)}). ${REGISTRY_HINT}`,
      );
    } else if (ATTRIBUTE_SELECTOR.test(literal.value) || SELECTOR_FUNCTION.test(literal.value)) {
      violations.push(
        `${path}:${literal.line} holds a CSS selector in a string (${literal.value.trim().slice(0, 60)}). ${REGISTRY_HINT}`,
      );
    }
  }
  return violations;
}

/**
 * The network folder of a repository-relative path under the scanned directory, for example
 * `instagram` for `packages/connectors/src/instagram/profile/snapshot.ts`. `null` for a file
 * directly under `src` and for the shared folder, which is not a network.
 */
function networkOf(path) {
  const [network, ...rest] = path.slice(SCANNED_DIR.length + 1).split("/");
  return rest.length > 0 && network !== SHARED_DIR ? network : null;
}

/** True for a network's registry file. `path` is repository-relative with `/` separators. */
function isRegistryPath(path) {
  return networkOf(path) !== null && path.split("/").at(-1) === REGISTRY_NAME;
}

/** True for a source file the rules apply to. `path` is repository-relative with `/` separators. */
function isScannedPath(path) {
  return path.endsWith(".ts") && !isRegistryPath(path) && !SKIPPED_FILE.test(path);
}

/**
 * Every network folder needs exactly one registry. Without one its selectors have no home, and a
 * second one splits the ids that a drift report depends on.
 *
 * @param {string[]} paths repository-relative paths of all `.ts` files under the scanned directory
 * @returns {string[]} one message per network that does not have exactly one registry
 */
function findRegistryProblems(paths) {
  const networks = new Set(paths.map(networkOf).filter((network) => network !== null));
  const problems = [];
  for (const network of [...networks].sort((a, b) => a.localeCompare(b))) {
    const registries = paths.filter((path) => networkOf(path) === network && isRegistryPath(path));
    if (registries.length !== 1) {
      problems.push(
        `${SCANNED_DIR}/${network} holds ${registries.length} ${REGISTRY_NAME} files (${registries.join(", ") || "none"}). A network folder needs exactly one.`,
      );
    }
  }
  return problems;
}

function listFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(join(directory, entry.name)) : [join(directory, entry.name)],
  );
}

function main() {
  const check = createCheck("check-connector-selectors");
  let scanned = 0;
  const paths = listFiles(join(ROOT, SCANNED_DIR))
    .map((file) => relative(ROOT, file).split(sep).join("/"))
    .filter((path) => path.endsWith(".ts"));
  for (const problem of findRegistryProblems(paths)) {
    check.add(problem); // diagnostic-message: remedy-in-value findRegistryProblems()
  }
  for (const path of paths) {
    if (!isScannedPath(path)) {
      continue;
    }
    const file = join(ROOT, path);
    scanned += 1;
    for (const message of findViolations(readFileSync(file, "utf8"), path)) {
      // The violation text already ends with the remedy, so nothing is added here.
      check.add(message); // diagnostic-message: remedy-in-value findViolations()
    }
  }
  check.ok(`${scanned} files`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

export { findRegistryProblems, findViolations, isRegistryPath, isScannedPath, scan };
