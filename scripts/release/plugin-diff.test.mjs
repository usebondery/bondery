import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { comparePluginRefs, diffPluginTrees, previousProductionTag } from "./plugin-diff.mjs";

const NOT_A_PRODUCTION_TAG_U_RE = /not a production tag/u;
const ONLY_THE_VERSION_DIFFERS_U_RE = /only the version differs/u;
const DOES_NOT_EXIST_U_RE = /does not exist/u;
const IS_NOT_IN_U_RE = /is not in/u;
const MODIFIED_SKILLS_A_SKILL_MD_RE = /modified skills\/a\/SKILL\.md/u;

const SCRIPT = fileURLToPath(new URL("./plugin-diff.mjs", import.meta.url));

describe("previousProductionTag", () => {
  const tags = [
    "v1.9.0",
    "v1.10.0",
    "v1.10.1",
    "v1.11.0-rc.1",
    "v1.11.0",
    "v1.12.0-rc.2",
    "v2.0.0",
    "nightly",
  ];

  it("picks the highest lower production tag by semver, not by text", () => {
    assert.equal(previousProductionTag("v1.12.0", tags), "v1.11.0");
    assert.equal(previousProductionTag("v1.11.0", tags), "v1.10.1");
    assert.equal(previousProductionTag("v1.10.0", tags), "v1.9.0");
  });

  it("ignores release candidates and the head tag itself", () => {
    assert.equal(previousProductionTag("v1.11.0", ["v1.11.0", "v1.11.0-rc.1"]), null);
    assert.equal(previousProductionTag("v1.12.0", ["v1.11.0-rc.3"]), null);
  });

  it("returns null when no lower tag exists and rejects a non-production head", () => {
    assert.equal(previousProductionTag("v1.0.0", tags), null);
    assert.throws(() => previousProductionTag("v1.0.0-rc.1", tags), NOT_A_PRODUCTION_TAG_U_RE);
  });
});

describe("diffPluginTrees", () => {
  const manifest = (version, name = "bondery") =>
    Buffer.from(JSON.stringify({ name, version }), "utf8");
  const tree = (version, extra = {}) =>
    new Map([
      ["plugin.json", manifest(version)],
      ["a.md", Buffer.from("a")],
      ...Object.entries(extra),
    ]);

  it("treats a version-only change as unchanged", () => {
    const result = diffPluginTrees(tree("1.0.0"), tree("1.1.0"), "plugin.json");
    assert.equal(result.changed, false);
    assert.match(result.summary.join("\n"), ONLY_THE_VERSION_DIFFERS_U_RE);
  });

  it("reports a changed, an added, and a removed file", () => {
    const head = tree("1.1.0", { "b.md": Buffer.from("b") });
    head.set("a.md", Buffer.from("changed"));
    const result = diffPluginTrees(tree("1.0.0"), head, "plugin.json");
    assert.equal(result.changed, true);
    assert.deepEqual(result.summary.sort(), ["added b.md", "modified a.md"]);
    const removed = diffPluginTrees(
      tree("1.0.0"),
      new Map([["plugin.json", manifest("1.0.0")]]),
      "plugin.json",
    );
    assert.deepEqual(removed.summary, ["removed a.md"]);
  });

  it("reports a manifest change other than the version", () => {
    const head = tree("1.0.0");
    head.set("plugin.json", manifest("1.0.0", "other"));
    assert.deepEqual(diffPluginTrees(tree("1.0.0"), head, "plugin.json").summary, [
      "modified plugin.json",
    ]);
  });

  it("treats a missing base tree as changed", () => {
    assert.equal(diffPluginTrees(null, tree("1.0.0"), "plugin.json").changed, true);
  });
});

describe("comparePluginRefs and the CLI", () => {
  let repo;

  function git(...args) {
    return execFileSync(
      "git",
      [
        "-c",
        "user.name=test",
        "-c",
        "user.email=test@example.test",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "core.autocrlf=false",
        ...args,
      ],
      { cwd: repo, encoding: "utf8" },
    ).trim();
  }

  function write(path, body) {
    const abs = join(repo, path);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }

  function commit(label, files, tag) {
    for (const [path, body] of Object.entries(files)) {
      write(path, body);
    }
    git("add", "-A");
    git("commit", "-m", label);
    if (tag) {
      git("tag", tag);
    }
  }

  const claudeManifest = (version) => JSON.stringify({ name: "bondery", version }, null, 2);
  const openaiManifest = (version) => JSON.stringify({ name: "bondery", version }, null, 2);

  before(() => {
    repo = mkdtempSync(join(tmpdir(), "bondery-plugin-diff-"));
    git("init", "--quiet", "--initial-branch=main");
    commit("empty", { "README.md": "x" }, "v0.9.0");
    commit(
      "first plugin",
      {
        "llm-plugins/claude/.claude-plugin/plugin.json": claudeManifest("1.0.0"),
        "llm-plugins/claude/skills/a/SKILL.md": "a",
        "llm-plugins/openai/plugin.json": openaiManifest("1.0.0"),
        "llm-plugins/openai/skills/a/SKILL.md": "a",
      },
      "v1.0.0",
    );
    commit(
      "version bump",
      {
        "llm-plugins/claude/.claude-plugin/plugin.json": claudeManifest("1.1.0"),
        "llm-plugins/openai/plugin.json": openaiManifest("1.1.0"),
      },
      "v1.1.0",
    );
    commit(
      "content change",
      {
        "llm-plugins/claude/skills/a/SKILL.md": "changed",
        "llm-plugins/openai/plugin.json": openaiManifest("1.2.0"),
      },
      "v1.2.0",
    );
  });

  after(() => rmSync(repo, { force: true, recursive: true }));

  it("reports a version-only change as unchanged for both hosts", () => {
    for (const host of ["claude", "openai"]) {
      const result = comparePluginRefs({ base: "v1.0.0", cwd: repo, head: "v1.1.0", host });
      assert.equal(result.changed, false, host);
    }
  });

  it("reports a content change", () => {
    const claude = comparePluginRefs({ base: "v1.1.0", cwd: repo, head: "v1.2.0", host: "claude" });
    assert.equal(claude.changed, true);
    assert.deepEqual(claude.summary, ["modified skills/a/SKILL.md"]);
    const openai = comparePluginRefs({ base: "v1.1.0", cwd: repo, head: "v1.2.0", host: "openai" });
    assert.equal(openai.changed, false);
  });

  it("treats a base that lacks the plugin folder as changed", () => {
    const result = comparePluginRefs({ base: "v0.9.0", cwd: repo, head: "v1.0.0", host: "claude" });
    assert.equal(result.changed, true);
  });

  it("fails on a missing base ref unless --allow-missing-base is set", () => {
    assert.throws(
      () => comparePluginRefs({ base: "no-such-ref", cwd: repo, head: "v1.0.0", host: "claude" }),
      DOES_NOT_EXIST_U_RE,
    );
    const result = comparePluginRefs({
      allowMissingBase: true,
      base: "no-such-ref",
      cwd: repo,
      head: "v1.0.0",
      host: "claude",
    });
    assert.equal(result.changed, true);
  });

  it("fails when the head lacks the plugin folder", () => {
    assert.throws(
      () => comparePluginRefs({ base: "v0.9.0", cwd: repo, head: "v0.9.0", host: "claude" }),
      IS_NOT_IN_U_RE,
    );
  });

  it("prints changed=false or changed=true on stdout and the summary on stderr", () => {
    const run = (...args) =>
      spawnSync(process.execPath, [SCRIPT, ...args], { cwd: repo, encoding: "utf8" });
    const same = run("--host", "claude", "--base", "v1.0.0", "--head", "v1.1.0");
    assert.equal(same.status, 0, same.stderr);
    assert.equal(same.stdout.trim(), "changed=false");
    assert.match(same.stderr, ONLY_THE_VERSION_DIFFERS_U_RE);
    const different = run("--host", "claude", "--base", "v1.1.0", "--head", "v1.2.0");
    assert.equal(different.stdout.trim(), "changed=true");
    assert.match(different.stderr, MODIFIED_SKILLS_A_SKILL_MD_RE);
    const missing = run(
      "--host",
      "claude",
      "--base",
      "nope",
      "--head",
      "v1.2.0",
      "--allow-missing-base",
    );
    assert.equal(missing.stdout.trim(), "changed=true");
    assert.equal(run("--host", "claude", "--base", "nope", "--head", "v1.2.0").status, 1);
  });

  it("resolves the previous production tag from the repository tags", () => {
    git("tag", "v1.3.0-rc.1");
    const result = spawnSync(process.execPath, [SCRIPT, "--previous-production-tag", "v1.2.0"], {
      cwd: repo,
      encoding: "utf8",
    });
    assert.equal(result.stdout.trim(), "v1.1.0");
    const none = spawnSync(process.execPath, [SCRIPT, "--previous-production-tag", "v0.9.0"], {
      cwd: repo,
      encoding: "utf8",
    });
    assert.equal(none.stdout.trim(), "");
    assert.equal(none.status, 0);
  });
});
