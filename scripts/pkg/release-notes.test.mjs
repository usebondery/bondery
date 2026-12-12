import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";

import {
  coreVersion,
  isPluginEntry,
  NO_PLUGIN_CHANGES_LINE,
  parseBullets,
  RELEASE_NOTES_MAX_LENGTH,
  renderOpenAiReleaseNotes,
  renderReleaseNotes,
  stripMarkdown,
} from "./llm-plugins/release-notes.mjs";

const ACCEPTS_4000_U_RE = /accepts 4000/u;
const PLUGINS_THE_OPENAI_PLUGIN_LISTS_RE = /Plugins: the OpenAI plugin lists the new skill\./u;
const CHANGELOG_1_13_0_U_RE = /changelog\/1\.13\.0$/u;
const MCP_ONLY_IN_UNRELEASED_U_RE = /^- MCP: only in unreleased\./u;
const CHANGELOG_1_14_0_U_RE = /changelog\/1\.14\.0$/u;
const DOES_NOT_EXIST_U_RE = /does not exist/u;

const PAGE = `---
title: "1.13.0"
---

## [1.13.0] - 01.01.2027

### ✨ Added

- Chat and MCP: the \`search_contacts\` tool now accepts [tag filters](https://usebondery.com/docs/apps/mcp),
  so an agent can narrow a search.
- API: a new endpoint for something unrelated.
- **Plugins:** the OpenAI plugin lists the **new** skill.
- Webapp: mentions MCP only in the body, so it does not count.

### 🔄 Changed

- MCP: sign-in asks for \`mcp:read\` first.
- Mobile: nothing for the plugin.

### Breaking

- **MCP sign-in:** reconnect the plugin after you upgrade.
- **API change:** not a plugin entry.

\`\`\`md
- MCP: inside a fence, so it is skipped
\`\`\`
`;

describe("coreVersion", () => {
  it("removes an -rc.N suffix only", () => {
    assert.equal(coreVersion("1.12.0-rc.2"), "1.12.0");
    assert.equal(coreVersion("1.12.0"), "1.12.0");
  });
});

describe("stripMarkdown", () => {
  it("keeps link labels and drops backticks and bold markers", () => {
    assert.equal(
      stripMarkdown("**Bold** and `code` and [a link](https://x.test/y) and ![img](z.png)."),
      "Bold and code and a link and img.",
    );
  });

  it("collapses whitespace", () => {
    assert.equal(stripMarkdown("a \n  b\t\tc"), "a b c");
  });
});

describe("parseBullets", () => {
  it("joins indented continuation lines and skips fenced blocks", () => {
    const bullets = parseBullets(PAGE);
    assert.ok(
      bullets[0].endsWith(
        "tag filters](https://usebondery.com/docs/apps/mcp), so an agent can narrow a search.",
      ),
    );
    assert.equal(
      bullets.some((bullet) => bullet.includes("inside a fence")),
      false,
    );
    assert.equal(bullets.length, 8);
  });
});

describe("isPluginEntry", () => {
  it("matches MCP and Plugin(s) as whole words in the area prefix", () => {
    for (const text of [
      "Chat and MCP: x",
      "MCP: x",
      "Plugins: x",
      "Plugin: x",
      "mcp: x",
      "Webapp, MCP: x",
    ]) {
      assert.equal(isPluginEntry(text), true, text);
    }
  });

  it("does not match other areas, a body mention, or a missing colon", () => {
    for (const text of [
      "API: x",
      "Webapp: mentions MCP",
      "MCP without a colon",
      "Pluginsx: x",
      "XMCP: x",
    ]) {
      assert.equal(isPluginEntry(text), false, text);
    }
  });
});

describe("renderReleaseNotes", () => {
  it("lists only plugin entries, in page order, as plain text, then the changelog link", () => {
    assert.equal(
      renderReleaseNotes({ core: "1.13.0", source: PAGE }),
      [
        "- Chat and MCP: the search_contacts tool now accepts tag filters, so an agent can narrow a search.",
        "- Plugins: the OpenAI plugin lists the new skill.",
        "- MCP: sign-in asks for mcp:read first.",
        "- MCP sign-in: reconnect the plugin after you upgrade.",
        "",
        "Full changelog: https://usebondery.com/docs/changelog/1.13.0",
      ].join("\n"),
    );
  });

  it("says so when nothing matches", () => {
    assert.equal(
      renderReleaseNotes({ core: "1.13.0", source: "### Added\n\n- API: x\n- Webapp: y\n" }),
      `${NO_PLUGIN_CHANGES_LINE}\n\nFull changelog: https://usebondery.com/docs/changelog/1.13.0`,
    );
  });

  it("fails loudly past 4000 characters and never truncates", () => {
    const long = `- MCP: ${"word ".repeat(900)}\n`;
    assert.ok(long.length > RELEASE_NOTES_MAX_LENGTH);
    assert.throws(() => renderReleaseNotes({ core: "1.13.0", source: long }), ACCEPTS_4000_U_RE);
    const fits = `- MCP: ${"w".repeat(3900)}\n`;
    assert.ok(
      renderReleaseNotes({ core: "1.13.0", source: fits }).length <= RELEASE_NOTES_MAX_LENGTH,
    );
  });
});

describe("renderOpenAiReleaseNotes", () => {
  const dir = mkdtempSync(join(tmpdir(), "bondery-notes-test-"));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "1.13.0.mdx"), PAGE);
  writeFileSync(join(dir, "unreleased.mdx"), "- MCP: only in unreleased.\n");
  after(() => rmSync(dir, { force: true, recursive: true }));

  it("reads the core version page for a production version and for an RC", () => {
    for (const version of ["1.13.0", "1.13.0-rc.3"]) {
      const notes = renderOpenAiReleaseNotes({ changelogDir: dir, requirePage: true, version });
      assert.match(notes, PLUGINS_THE_OPENAI_PLUGIN_LISTS_RE);
      assert.match(notes, CHANGELOG_1_13_0_U_RE);
    }
  });

  it("falls back to unreleased.mdx when the page is missing and the page is not required", () => {
    const notes = renderOpenAiReleaseNotes({ changelogDir: dir, version: "1.14.0-rc.1" });
    assert.match(notes, MCP_ONLY_IN_UNRELEASED_U_RE);
    assert.match(notes, CHANGELOG_1_14_0_U_RE);
  });

  it("fails when the page is required and missing", () => {
    assert.throws(
      () => renderOpenAiReleaseNotes({ changelogDir: dir, requirePage: true, version: "1.14.0" }),
      DOES_NOT_EXIST_U_RE,
    );
  });
});
