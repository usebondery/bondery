import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  loadPluginSource,
  readBrandPrimaryColor,
  renderClaudeTree,
  renderMcpSkills,
  renderMcpSkillsModule,
  renderOpenAiTree,
  withReleaseNotes,
} from "./build-llm-plugins.mjs";
import { createZip, readCentralDirectory, readEntryData } from "./llm-plugins/zip.mjs";

const CONNECT_THE_BONDERY_PLUGIN_IN_RE =
  /connect the Bondery plugin in ChatGPT or Codex and sign in/u;
const NON_EMPTY_U_RE = /non-empty/u;
const FULL_CHANGELOG_U_RE = /Full changelog: /u;
const ONLY_APPLY_TOGETHER_WITH_ZIP_RE = /only apply together with --zip/u;

const CATCH_UP_RE = /`catch-up`/u;
const SHARE_PERSON_RE = /`share-person`/u;
const CONNECT_THE_BONDERY_PLUGIN_IN_CHATGPT_RE = CONNECT_THE_BONDERY_PLUGIN_IN_RE;
const SIGNED_OUT_RE = /- \*\*Signed out:\*\*/u;
const INSTALL_THE_BONDERY_PLUGIN_IN_CHATGPT_RE = /Install the Bondery plugin in ChatGPT or Codex/u;
const THE_BONDERY_MCP_SERVER_IS_NOT_RE = /the Bondery MCP server is not connected/u;

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const FIXTURE_VERSION = "0.0.0-fixture";
const SKILLS = ["catch-up", "get-to-know", "onboarding", "reach-out", "remember", "share-person"];

const { config, files } = loadPluginSource(root);
const claude = renderClaudeTree(config, files, FIXTURE_VERSION);
const openai = renderOpenAiTree(config, files, FIXTURE_VERSION);
const mcpSkills = renderMcpSkills(config, files);

/**
 * @param {unknown} value
 * @returns {unknown}
 */
function asUnknown(value) {
  return value;
}

function json(tree, rel) {
  return asUnknown(JSON.parse(tree.get(rel).toString("utf8")));
}

describe("llm plugin build", () => {
  it("stamps the fixture version and does not read a config version", () => {
    assert.equal(Object.hasOwn(config, "version"), false);
    assert.equal(json(claude, ".claude-plugin/plugin.json").version, FIXTURE_VERSION);
    assert.equal(json(openai, "plugin.json").version, FIXTURE_VERSION);
  });

  it("sets the host MCP types and CIMD auth", () => {
    const claudeMcp = json(claude, ".mcp.json");
    const openaiMcp = json(openai, "mcp.json");
    assert.equal(claudeMcp.mcpServers.bondery.type, "http");
    assert.equal(openaiMcp.mcpServers.bondery.type, "streamable-http");
    const { auth } = openaiMcp.mcpServers.bondery.extensions["com.openai"];
    assert.equal(auth.type, "oauth");
    assert.equal(auth.client.mode, "cimd");
    assert.equal(Object.hasOwn(auth, "clientSecret"), false);
    assert.equal(Object.hasOwn(auth.client, "clientId"), false);
    assert.equal(Object.hasOwn(auth.client, "clientSecret"), false);
    assert.equal(JSON.stringify(openaiMcp).includes("clientSecret"), false);
  });

  it("writes the OpenAI OAuth block from the source config, with no client id or secret", () => {
    const { auth } = json(openai, "mcp.json").mcpServers.bondery.extensions["com.openai"];
    const source = config.hosts.openai.auth;
    assert.deepEqual(auth, { ...source, client: { mode: "cimd" } });
    assert.ok(auth.authorizationUrl.startsWith("https://"));
    assert.ok(auth.tokenUrl.startsWith("https://"));
    assert.ok(auth.baseScopes.includes("mcp:read"));
    assert.ok(auth.defaultScopes.includes("mcp:write"));
    assert.equal(auth.oidcScopesSupported.includes("profile"), true);
    assert.equal(auth.baseScopes.includes("profile"), false);
    assert.equal(JSON.stringify(json(openai, "plugin.json")).includes('"auth"'), false);
    for (const key of ["clientId", "clientSecret"]) {
      assert.equal(JSON.stringify(auth).includes(key), false, key);
    }
  });

  it("puts onboardingSkill beside interface, never inside it", () => {
    const extension = json(openai, "plugin.json").extensions["com.openai"];
    assert.equal(extension.onboardingSkill, "./skills/onboarding/SKILL.md");
    assert.equal(Object.hasOwn(extension.interface, "onboardingSkill"), false);
  });

  it("names only sample-data contacts in the review test prompts", () => {
    // The reviewer account imports this export, so a name outside it fails review.
    const zip = readFileSync(
      join(root, "packages/tests/sample-data/bondery/bondery-sample-export.zip"),
    );
    const people = readCentralDirectory(zip).find((entry) => entry.name === "people.json");
    const names = JSON.parse(readEntryData(zip, people).toString("utf8")).records.map((person) =>
      [person.firstName, person.lastName].filter(Boolean).join(" "),
    );
    const { negative, positive } = config.hosts.openai.review.test_cases;
    for (const { prompt } of [...positive, ...negative]) {
      const rest = names.reduce((text, name) => text.replaceAll(name, ""), prompt);
      // Any capitalized word left mid-sentence is a name the export does not hold.
      const unknown = rest.match(/(?<!^|[.?!] )\b(?!Bondery\b)[A-Z][a-z]+/gu);
      assert.equal(unknown, null, prompt);
    }
  });

  it("keeps the plugin description within the OpenAI limit of 1024", () => {
    assert.ok(json(openai, "plugin.json").description.length <= 1024);
  });

  it("sets brand colors, dark icons, author email, and an unrestricted country list", () => {
    const brand = readBrandPrimaryColor(root);
    const manifest = json(openai, "plugin.json");
    const iface = manifest.extensions["com.openai"].interface;
    assert.equal(manifest.author.email, "team@usebondery.com");
    assert.equal(json(claude, ".claude-plugin/plugin.json").author.email, "team@usebondery.com");
    assert.equal(iface.brandColor, brand);
    assert.equal(iface.brandColorDark, brand);
    assert.equal(iface.logoDark, "./assets/icon.png");
    assert.equal(iface.composerIconDark, "./assets/icon.png");
    assert.equal(manifest.extensions["com.openai"].onboardingSkill, "./skills/onboarding/SKILL.md");
    assert.deepEqual(manifest.extensions["com.openai"].publication.countries, []);
    assert.match(openai.get("skills/onboarding/SKILL.md").toString("utf8"), CATCH_UP_RE);
    assert.match(openai.get("skills/onboarding/SKILL.md").toString("utf8"), SHARE_PERSON_RE);
  });

  it("keeps the OpenAI subtitle within 30 characters", () => {
    const subtitle = json(openai, "plugin.json").extensions["com.openai"].interface
      .shortDescription;
    assert.equal(subtitle, "People you mean to remember");
    assert.ok(subtitle.length <= 30);
  });

  it("replaces the connect block and removes the markers", () => {
    for (const [rel, body] of claude) {
      if (rel.endsWith(".png")) {
        continue;
      }
      assert.equal(body.toString("utf8").includes("llm-plugin-connect"), false, rel);
    }
    const skill = openai.get("skills/catch-up/SKILL.md").toString("utf8");
    assert.equal(skill.includes("llm-plugin-connect"), false);
    assert.match(skill, CONNECT_THE_BONDERY_PLUGIN_IN_CHATGPT_RE);
    assert.match(skill, SIGNED_OUT_RE);
    const readme = openai.get("README.md").toString("utf8");
    assert.equal(readme.includes("llm-plugin-connect"), false);
    assert.match(readme, INSTALL_THE_BONDERY_PLUGIN_IN_CHATGPT_RE);
  });

  it("keeps Claude out of the OpenAI tree", () => {
    for (const [rel, body] of openai) {
      if (rel.endsWith(".png")) {
        continue;
      }
      assert.equal(body.toString("utf8").includes("Claude"), false, rel);
    }
  });

  it("serves every plugin skill over MCP with the MCP connect line", () => {
    assert.deepEqual(
      [...mcpSkills.keys()],
      SKILLS.map((name) => `${name}/SKILL.md`),
    );
    for (const [rel, body] of mcpSkills) {
      assert.equal(body.includes("llm-plugin-connect"), false, rel);
      assert.equal(body.includes("Claude"), false, rel);
      assert.match(body, THE_BONDERY_MCP_SERVER_IS_NOT_RE, rel);
    }
    const pluginSkill = openai.get("skills/catch-up/SKILL.md").toString("utf8");
    const before = pluginSkill.slice(0, pluginSkill.indexOf("- **Not connected:**"));
    assert.ok(mcpSkills.get("catch-up/SKILL.md").startsWith(before));
  });

  it("matches the committed MCP skills module", () => {
    const committed = readFileSync(join(root, "apps/api/src/routes/mcp/skills.generated.ts"));
    assert.ok(renderMcpSkillsModule(mcpSkills).equals(committed));
  });

  it("keeps the Claude icon in .claude-plugin and the listing links from the source config", () => {
    const manifest = json(claude, ".claude-plugin/plugin.json");
    assert.equal(manifest.icon, "./.claude-plugin/icon.png");
    assert.ok(claude.has(".claude-plugin/icon.png"));
    assert.equal(claude.has("assets/icon.png"), false);
    assert.equal(manifest.documentationUrl, config.links.documentation);
    assert.equal(manifest.supportUrl, config.links.support);
    assert.equal(manifest.privacyPolicyUrl, config.links.privacy);
    assert.equal(manifest.termsOfServiceUrl, config.links.terms);
    assert.ok(openai.has("assets/icon.png"));
  });

  it("matches the current Claude manifest, MCP file, and skill bytes", () => {
    const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    const release = renderClaudeTree(config, files, version);
    assert.ok(
      release
        .get(".claude-plugin/plugin.json")
        .equals(readFileSync(join(root, "llm-plugins/claude/.claude-plugin/plugin.json"))),
    );
    assert.ok(
      release.get(".mcp.json").equals(readFileSync(join(root, "llm-plugins/claude/.mcp.json"))),
    );
    for (const name of SKILLS) {
      const rel = `skills/${name}/SKILL.md`;
      assert.ok(release.get(rel).equals(readFileSync(join(root, "llm-plugins/claude", rel))), rel);
    }
  });
  it("adds release notes to a copy of the tree and leaves the committed tree alone", () => {
    const notes = "- MCP: Example.\n\nFull changelog: https://usebondery.com/docs/changelog/1.0.0";
    const withNotes = withReleaseNotes(openai, notes);
    assert.equal(
      json(withNotes, "plugin.json").extensions["com.openai"].publication.release_notes,
      notes,
    );
    assert.equal(
      Object.hasOwn(
        json(openai, "plugin.json").extensions["com.openai"].publication,
        "release_notes",
      ),
      false,
    );
    for (const [rel, body] of openai) {
      assert.ok(rel === "plugin.json" || withNotes.get(rel).equals(body), rel);
    }
    assert.throws(() => withReleaseNotes(openai, "  "), NON_EMPTY_U_RE);
  });

  it("packs the same tree into byte-identical ZIPs that a reader can open", () => {
    const first = createZip(openai);
    const second = createZip(new Map([...openai].reverse()));
    assert.equal(
      createHash("sha256").update(first).digest("hex"),
      createHash("sha256").update(second).digest("hex"),
    );
    const entries = readCentralDirectory(first);
    assert.deepEqual(
      entries.map((entry) => entry.name),
      [...openai.keys()].sort((left, right) => Number(left > right) - Number(left < right)),
    );
    for (const entry of entries) {
      assert.ok(readEntryData(first, entry).equals(openai.get(entry.name)), entry.name);
    }
  });

  it("writes no committed tree when it packs a ZIP", () => {
    const dir = mkdtempSync(join(tmpdir(), "bondery-zip-test-"));
    try {
      const before = readFileSync(join(root, "llm-plugins/openai/plugin.json"));
      const out = join(dir, "out.zip");
      const result = spawnSync(
        process.execPath,
        [join(root, "scripts/pkg/build-llm-plugins.mjs"), "--zip", "--out", out],
        { encoding: "utf8" },
      );
      assert.equal(result.status, 0, result.stderr);
      assert.ok(readFileSync(join(root, "llm-plugins/openai/plugin.json")).equals(before));
      const entries = readCentralDirectory(readFileSync(out));
      const manifest = entries.find((entry) => entry.name === "plugin.json");
      const body = readEntryData(readFileSync(out), manifest).toString("utf8");
      assert.equal(body.includes("release_notes"), false);
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  });

  it("adds release notes to the ZIP only with --release-notes", () => {
    const dir = mkdtempSync(join(tmpdir(), "bondery-zip-test-"));
    try {
      const out = join(dir, "out.zip");
      const result = spawnSync(
        process.execPath,
        [join(root, "scripts/pkg/build-llm-plugins.mjs"), "--zip", "--release-notes", "--out", out],
        { encoding: "utf8" },
      );
      assert.equal(result.status, 0, result.stderr);
      const zip = readFileSync(out);
      const manifest = readCentralDirectory(zip).find((entry) => entry.name === "plugin.json");
      const parsed = JSON.parse(readEntryData(zip, manifest).toString("utf8"));
      assert.match(parsed.extensions["com.openai"].publication.release_notes, FULL_CHANGELOG_U_RE);
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  });

  it("rejects --out and --release-notes without --zip", () => {
    for (const flags of [["--release-notes"], ["--out", "x.zip"]]) {
      const result = spawnSync(
        process.execPath,
        [join(root, "scripts/pkg/build-llm-plugins.mjs"), ...flags],
        { encoding: "utf8" },
      );
      assert.notEqual(result.status, 0, flags.join(" "));
      assert.match(result.stderr, ONLY_APPLY_TOGETHER_WITH_ZIP_RE);
    }
  });
});
