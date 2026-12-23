#!/usr/bin/env node
/**
 * Build the Claude and OpenAI plugin trees, and the skill catalog the API serves over MCP,
 * from `llm-plugins/src`. The skills in `llm-plugins/src/skills` are the one source for all three.
 * The config has no version.
 *
 * Usage: node scripts/pkg/build-llm-plugins.mjs [--check] [--zip [--out <path>] [--release-notes]]
 *
 *   (no flag)         Write the committed trees and the MCP skills module.
 *   --check           Fail when a committed tree differs from the build output. Writes nothing.
 *   --zip             Render the OpenAI tree in memory and pack it into a deterministic ZIP.
 *                     Writes no committed tree. The ZIP is never committed.
 *   --out <path>      ZIP path. Default: .temp/bondery-openai-plugin-<version>.zip
 *   --release-notes   Put the plugin-related changelog entries into the ZIP's plugin.json at
 *                     extensions["com.openai"].publication.release_notes. A production version
 *                     (no -rc. suffix) needs its changelog page. A release candidate falls back to
 *                     docs/changelog/unreleased.mdx.
 *
 * Rendering lives in `llm-plugins/render.mjs`; config validation in
 * `llm-plugins/validate-config.mjs`; folder reads, writes and ZIP packing in
 * `llm-plugins/trees.mjs`; release notes in `llm-plugins/release-notes.mjs`.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { repoRoot } from "./llm-plugins/paths.mjs";
import { loadPluginSource, readRootVersion } from "./llm-plugins/plugin-source.mjs";
import { renderOpenAiReleaseNotes } from "./llm-plugins/release-notes.mjs";
import {
  renderClaudeTree,
  renderMcpSkills,
  renderMcpSkillsModule,
  renderOpenAiTree,
  withReleaseNotes,
} from "./llm-plugins/render.mjs";
import { diffTree, writeTree, writeZip } from "./llm-plugins/trees.mjs";

const MCP_SKILLS_MODULE = "apps/api/src/routes/mcp/skills.generated.ts";

const BOOLEAN_FLAGS = ["--check", "--zip", "--release-notes"];

function parseArgs(args) {
  const outAt = args.indexOf("--out");
  const out = outAt === -1 ? null : (args[outAt + 1] ?? "");
  if (out !== null && (out === "" || out.startsWith("--"))) {
    throw new Error("--out needs a file path.");
  }
  for (const [index, arg] of args.entries()) {
    const isOutValue = outAt !== -1 && index === outAt + 1;
    if (!isOutValue && arg !== "--out" && !BOOLEAN_FLAGS.includes(arg)) {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  const options = {
    check: args.includes("--check"),
    out,
    releaseNotes: args.includes("--release-notes"),
    zip: args.includes("--zip"),
  };
  if (!options.zip && (out !== null || options.releaseNotes)) {
    throw new Error("--out and --release-notes only apply together with --zip.");
  }
  return options;
}

function checkTrees(root, version, claude, openai, mcpSkills) {
  const mcpSkillsPath = join(root, MCP_SKILLS_MODULE);
  const mcpCurrent = existsSync(mcpSkillsPath) ? readFileSync(mcpSkillsPath) : null;
  const diffs = [
    ...diffTree(join(root, "llm-plugins/claude"), claude).map(
      (item) => `llm-plugins/claude: ${item}`,
    ),
    ...diffTree(join(root, "llm-plugins/openai"), openai).map(
      (item) => `llm-plugins/openai: ${item}`,
    ),
    ...(mcpCurrent?.equals(mcpSkills) ? [] : [`${MCP_SKILLS_MODULE}: content differs`]),
  ];
  if (diffs.length > 0) {
    throw new Error(
      `Plugin trees differ from the build output. Run node scripts/pkg/build-llm-plugins.mjs\n${diffs
        .map((diff) => `  - ${diff}`)
        .join("\n")}`,
    );
  }
  console.log(`Plugin trees match version ${version}.`);
}

/** The OpenAI tree for a ZIP: the committed tree plus, on request, this release's notes. */
function openAiTreeForZip(root, version, openai, withNotes) {
  if (!withNotes) {
    return openai;
  }
  const notes = renderOpenAiReleaseNotes({
    changelogDir: join(root, "docs/changelog"),
    requirePage: !version.includes("-rc."),
    version,
  });
  return withReleaseNotes(openai, notes);
}

function packZip(root, version, openai, options) {
  const tree = openAiTreeForZip(root, version, openai, options.releaseNotes);
  const out = options.out
    ? resolve(options.out)
    : join(root, ".temp", `bondery-openai-plugin-${version}.zip`);
  const zip = writeZip(tree, out);
  const sha256 = createHash("sha256").update(zip).digest("hex");
  console.log(`Wrote ${out} (${zip.length} bytes, sha256 ${sha256}).`);
}

function run(options) {
  const root = repoRoot();
  const version = readRootVersion(root);
  const { config, files } = loadPluginSource(root);
  const claude = renderClaudeTree(config, files, version);
  const openai = renderOpenAiTree(config, files, version);
  const mcpSkills = renderMcpSkillsModule(renderMcpSkills(config, files));

  if (options.check) {
    checkTrees(root, version, claude, openai, mcpSkills);
  } else if (!options.zip) {
    writeTree(join(root, "llm-plugins/claude"), claude);
    writeTree(join(root, "llm-plugins/openai"), openai);
    writeFileSync(join(root, MCP_SKILLS_MODULE), mcpSkills);
    console.log(`Wrote plugin trees at version ${version} and ${MCP_SKILLS_MODULE}.`);
  }
  if (options.zip) {
    packZip(root, version, openai, options);
  }
}

function main() {
  try {
    run(parseArgs(process.argv.slice(2)));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  main();
}

export { readBrandPrimaryColor } from "./llm-plugins/json-format.mjs";
export { loadPluginSource } from "./llm-plugins/plugin-source.mjs";
export {
  applyConnectBlock,
  renderClaudeTree,
  renderMcpSkills,
  renderMcpSkillsModule,
  renderOpenAiTree,
  withReleaseNotes,
} from "./llm-plugins/render.mjs";
