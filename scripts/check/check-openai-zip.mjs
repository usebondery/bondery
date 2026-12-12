/**
 * Verify an OpenAI plugin ZIP before a human submits it in the portal.
 *
 * Checks the OpenAI package rules, the CRC of every entry, and that the files equal the committed
 * `llm-plugins/openai` folder. `plugin.json` may differ only by `publication.release_notes`.
 * Exits non-zero and lists every problem when the ZIP fails.
 *
 * Usage: node scripts/check/check-openai-zip.mjs <zip> [--require-release-notes] [--json]
 *
 *   --require-release-notes   Fail when `publication.release_notes` is missing.
 *   --json                    Print the facts (version, sizes, release notes) as JSON on stdout.
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { readTree } from "../pkg/llm-plugins/trees.mjs";
import { verifyOpenAiZip } from "./llm-plugins/openai-zip.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const FLAGS = ["--json", "--require-release-notes"];
const USAGE =
  "Usage: node scripts/check/check-openai-zip.mjs <zip> [--require-release-notes] [--json]";

function parseArgs(args) {
  const unknown = args.find((arg) => arg.startsWith("--") && !FLAGS.includes(arg));
  if (unknown !== undefined) {
    throw new Error(`Unknown argument: ${unknown}`);
  }
  const paths = args.filter((arg) => !arg.startsWith("--"));
  const [zipPath] = paths;
  if (paths.length !== 1 || zipPath === undefined) {
    throw new Error(USAGE);
  }
  return {
    json: args.includes("--json"),
    requireReleaseNotes: args.includes("--require-release-notes"),
    zipPath,
  };
}

function main() {
  try {
    const options = parseArgs(process.argv.slice(2));
    const zip = readFileSync(resolve(options.zipPath));
    const committed = readTree(join(ROOT, "llm-plugins/openai"));
    const { facts, problems } = verifyOpenAiZip({
      committed,
      requireReleaseNotes: options.requireReleaseNotes,
      zip,
    });
    if (problems.length > 0) {
      console.error("check-openai-zip: failed\n");
      for (const problem of problems) {
        console.error(`  - ${problem}`);
      }
      process.exitCode = 1;
      return;
    }
    if (options.json) {
      console.log(JSON.stringify(facts));
    } else {
      console.log(`check-openai-zip: ok (${facts.entries} entries, ${facts.archiveBytes} bytes)`);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

main();
