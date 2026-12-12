import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { loadPluginSource } from "../pkg/build-llm-plugins.mjs";
import { stringifyJson } from "../pkg/llm-plugins/json-format.mjs";
import { repoRoot } from "../pkg/llm-plugins/paths.mjs";
import { renderOpenAiTree, withReleaseNotes } from "../pkg/llm-plugins/render.mjs";
import { readTree } from "../pkg/llm-plugins/trees.mjs";
import { createZip, readCentralDirectory } from "../pkg/llm-plugins/zip.mjs";
import { RELEASE_NOTES_LIMIT, verifyOpenAiZip } from "./llm-plugins/openai-zip.mjs";

const RELEASE_NOTES_IS_MISSING_U_RE = /release_notes is missing/u;
const LIMIT_4000_RE = /4000/u;
const NON_EMPTY_U_RE = /non-empty/u;
const SKILLS_CATCH_UP_SKILL_MD_RE = /skills\/catch-up\/SKILL\.md differs/u;
const PLUGIN_JSON_DIFFERS_U_RE = /plugin\.json differs/u;
const LICENSE_IS_IN_LLM_PLUGINS_RE = /LICENSE is in llm-plugins\/openai but not in the ZIP/u;
const NOTES_TXT_IS_IN_THE_RE = /notes\.txt is in the ZIP but not in llm-plugins\/openai/u;
const EXACTLY_ONE_PLUGIN_ROOT_U_RE = /exactly one plugin root/u;
const CLIENTSECRET_U_RE = /clientSecret/u;
const USERCONFIG_U_RE = /userConfig/u;
const WORD_CLAUDE_U_RE = /word Claude/u;
const CRC_32_U_RE = /CRC-32/u;
const BACKSLASH_U_RE = /backslash/u;

const CHECK_CLI = fileURLToPath(new URL("./check-openai-zip.mjs", import.meta.url));

const root = repoRoot();
const { config, files } = loadPluginSource(root);
const committed = readTree(join(root, "llm-plugins/openai"));
/** The committed plugin version, so the rendered tree equals the committed folder. */
const { version } = JSON.parse(committed.get("plugin.json").toString("utf8"));
const tree = renderOpenAiTree(config, files, version);
const NOTES = "- MCP: Example.\n\nFull changelog: https://usebondery.com/docs/changelog/1.0.0";

function verify(entries, options = {}) {
  return verifyOpenAiZip({ committed, zip: createZip(entries), ...options });
}

function withEntry(path, body) {
  const next = new Map(tree);
  next.set(path, body);
  return next;
}

describe("verifyOpenAiZip", () => {
  it("passes the committed tree, with and without release notes", () => {
    assert.deepEqual(verify(tree).problems, []);
    const { problems, facts } = verify(withReleaseNotes(tree, NOTES), {
      requireReleaseNotes: true,
    });
    assert.deepEqual(problems, []);
    assert.equal(facts.releaseNotes, NOTES);
    assert.equal(facts.version, version);
    assert.equal(facts.demoRecordingUrl, false);
    assert.equal(facts.entries, tree.size);
  });

  it("round-trips a ZIP built from disk bytes", () => {
    assert.deepEqual(verify(committed).problems, []);
  });

  it("fails when release notes are required and missing", () => {
    assert.match(
      verify(tree, { requireReleaseNotes: true }).problems.join("\n"),
      RELEASE_NOTES_IS_MISSING_U_RE,
    );
  });

  it("fails on oversized and blank release notes", () => {
    const short = verify(withReleaseNotes(tree, "x")).problems;
    assert.deepEqual(short, []);
    const manifest = JSON.parse(tree.get("plugin.json").toString("utf8"));
    manifest.extensions["com.openai"].publication.release_notes = "x".repeat(
      RELEASE_NOTES_LIMIT + 1,
    );
    const long = verify(withEntry("plugin.json", Buffer.from(stringifyJson(manifest))));
    assert.match(long.problems.join("\n"), LIMIT_4000_RE);
    manifest.extensions["com.openai"].publication.release_notes = "  ";
    const blank = verify(withEntry("plugin.json", Buffer.from(stringifyJson(manifest))));
    assert.match(blank.problems.join("\n"), NON_EMPTY_U_RE);
  });

  it("fails on a tampered skill file", () => {
    const next = withEntry("skills/catch-up/SKILL.md", Buffer.from("tampered"));
    assert.match(verify(next).problems.join("\n"), SKILLS_CATCH_UP_SKILL_MD_RE);
  });

  it("fails when plugin.json differs beyond release_notes", () => {
    const manifest = JSON.parse(tree.get("plugin.json").toString("utf8"));
    manifest.name = "other";
    const next = withEntry("plugin.json", Buffer.from(stringifyJson(manifest)));
    assert.match(verify(next).problems.join("\n"), PLUGIN_JSON_DIFFERS_U_RE);
  });

  it("fails on a missing and on an extra file", () => {
    const missing = new Map(tree);
    missing.delete("LICENSE");
    assert.match(verify(missing).problems.join("\n"), LICENSE_IS_IN_LLM_PLUGINS_RE);
    assert.match(
      verify(withEntry("notes.txt", "extra")).problems.join("\n"),
      NOTES_TXT_IS_IN_THE_RE,
    );
  });

  it("fails on banned paths", () => {
    for (const path of [
      "hooks/pre.json",
      "x/hooks",
      ".app.json",
      ".codex-plugin/plugin.json",
      ".mcp.json",
    ]) {
      assert.notEqual(verify(withEntry(path, "{}")).problems.length, 0, path);
    }
  });

  it("fails on a nested plugin root", () => {
    assert.match(
      verify(withEntry("nested/plugin.json", "{}")).problems.join("\n"),
      EXACTLY_ONE_PLUGIN_ROOT_U_RE,
    );
  });

  it("fails on clientSecret, userConfig, and the word Claude in a skill", () => {
    assert.match(
      verify(withEntry("README.md", "has clientSecret in it")).problems.join("\n"),
      CLIENTSECRET_U_RE,
    );
    assert.match(
      verify(withEntry("mcp.json", '{"userConfig":1}')).problems.join("\n"),
      USERCONFIG_U_RE,
    );
    assert.match(
      verify(withEntry("skills/catch-up/SKILL.md", "Claude says hi")).problems.join("\n"),
      WORD_CLAUDE_U_RE,
    );
  });

  it("fails on a wrong CRC", () => {
    const zip = createZip(tree);
    const [entry] = readCentralDirectory(zip);
    // The CRC sits at offset 16 of the central record. Find that record by its signature.
    const at = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    assert.ok(at > 0);
    zip.writeUInt32LE((entry.crc + 1) % 0x1_00_00_00_00, at + 16);
    const result = verifyOpenAiZip({ committed, zip });
    assert.match(result.problems.join("\n"), CRC_32_U_RE);
  });

  it("fails on bytes that are not a ZIP", () => {
    const result = verifyOpenAiZip({
      committed,
      zip: Buffer.from("not a zip file, only text here"),
    });
    assert.equal(result.problems.length, 1);
  });

  it("fails on an unsafe path inside a hand-built central directory", () => {
    const zip = createZip(new Map([["a/b.txt", "x"]]));
    const at = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    // Rewrite "a/b.txt" as "a\\b.txt" in the central record (same length).
    const nameAt = at + 46;
    assert.equal(zip.toString("utf8", nameAt, nameAt + 7), "a/b.txt");
    zip.write("a\\b.txt", nameAt, "utf8");
    assert.match(verifyOpenAiZip({ committed, zip }).problems.join("\n"), BACKSLASH_U_RE);
  });
});

describe("check-openai-zip CLI", () => {
  it("exits non-zero and lists problems for a bad file", async () => {
    const { spawnSync } = await import("node:child_process");
    const { mkdtempSync, rmSync, writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(join(tmpdir(), "bondery-zip-cli-"));
    try {
      const zipPath = join(dir, "bad.zip");
      writeFileSync(zipPath, createZip(withEntry("skills/catch-up/SKILL.md", "tampered")));
      const result = spawnSync(process.execPath, [CHECK_CLI, zipPath], { encoding: "utf8" });
      assert.equal(result.status, 1);
      assert.match(result.stderr, SKILLS_CATCH_UP_SKILL_MD_RE);
      const good = join(dir, "good.zip");
      writeFileSync(good, createZip(tree));
      const ok = spawnSync(process.execPath, [CHECK_CLI, good, "--json"], { encoding: "utf8" });
      assert.equal(ok.status, 0, ok.stderr);
      assert.equal(JSON.parse(ok.stdout).version, version);
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  });
});
