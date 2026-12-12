/**
 * Release notes for the OpenAI plugin ZIP.
 *
 * OpenAI keeps the old portal text when a ZIP omits `publication.release_notes`, so every release
 * ZIP carries fresh notes. The notes list only the changelog entries that change what the plugin
 * or the MCP server does for a user. The builder injects them at pack time. The committed
 * `llm-plugins/openai` folder never holds them.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** OpenAI accepts at most this many characters in `release_notes`. */
const RELEASE_NOTES_MAX_LENGTH = 4000;

const NO_PLUGIN_CHANGES_LINE = "No changes to tools, skills or sign-in in this version.";

const CHANGELOG_URL = "https://usebondery.com/docs/changelog";
const RC_SUFFIX_RE = /-rc\.\d+$/u;
const BULLET_RE = /^- (?<text>.*)$/u;
const CONTINUATION_RE = /^[ \t]+\S/u;
const FENCE_RE = /^\s*```/u;
const LINK_RE = /!?\[(?<label>[^\]]*)\]\([^)]*\)/gu;
const AREA_RE = /\b(?:MCP|Plugins?)\b/iu;
const LINE_BREAK_RE = /\r?\n/u;
const WHITESPACE_RE = /\s+/gu;

/** The release version without its `-rc.N` suffix. Changelog pages exist for core versions only. */
function coreVersion(version) {
  return version.replace(RC_SUFFIX_RE, "");
}

/** Markdown to plain text: link labels stay, backticks and bold markers go, spaces collapse. */
function stripMarkdown(text) {
  return text
    .replace(LINK_RE, (_match, label) => label)
    .replaceAll("`", "")
    .replaceAll("**", "")
    .replace(WHITESPACE_RE, " ")
    .trim();
}

/**
 * Every bullet in a changelog page, as one line of markdown each. An indented line continues the
 * bullet above it. A blank line, a heading, a paragraph, or a fenced block ends it.
 */
function parseBullets(source) {
  const bullets = [];
  let current = null;
  let inFence = false;
  for (const line of source.split(LINE_BREAK_RE)) {
    if (FENCE_RE.test(line)) {
      inFence = !inFence;
      current = null;
      continue;
    }
    if (inFence) {
      continue;
    }
    const bullet = BULLET_RE.exec(line);
    if (bullet) {
      current = [bullet.groups.text];
      bullets.push(current);
    } else if (current && CONTINUATION_RE.test(line)) {
      current.push(line.trim());
    } else {
      current = null;
    }
  }
  return bullets.map((parts) => parts.join(" "));
}

/**
 * True when the area prefix, the text before the first colon, names MCP or Plugin(s) as a whole
 * word. `Chat and MCP:` and `Plugins:` match. `API:` and `Webapp:` do not.
 */
function isPluginEntry(plainText) {
  const colon = plainText.indexOf(":");
  return colon !== -1 && AREA_RE.test(plainText.slice(0, colon));
}

/** The note text for one changelog page. Pure: pass the page source and the core version. */
function renderReleaseNotes({ core, source }) {
  const entries = parseBullets(source).map(stripMarkdown).filter(isPluginEntry);
  const link = `Full changelog: ${CHANGELOG_URL}/${core}`;
  const body =
    entries.length > 0 ? entries.map((entry) => `- ${entry}`).join("\n") : NO_PLUGIN_CHANGES_LINE;
  const notes = `${body}\n\n${link}`;
  if (notes.length > RELEASE_NOTES_MAX_LENGTH) {
    throw new Error(
      `Release notes are ${notes.length} characters. OpenAI accepts ${RELEASE_NOTES_MAX_LENGTH}. Shorten the MCP and Plugins entries in the changelog.`,
    );
  }
  return notes;
}

/**
 * Read the changelog page for `version` and render its notes.
 *
 * A production version reads `<core>.mdx`. A release candidate or a rehearsal reads
 * `unreleased.mdx` when that page does not exist yet. With `requirePage`, a missing page is an
 * error, so a production ZIP never ships notes taken from the wrong page.
 *
 * @param {{ version: string, changelogDir: string, requirePage?: boolean }} options
 */
function renderOpenAiReleaseNotes({ version, changelogDir, requirePage = false }) {
  const core = coreVersion(version);
  const page = join(changelogDir, `${core}.mdx`);
  if (existsSync(page)) {
    return renderReleaseNotes({ core, source: readFileSync(page, "utf8") });
  }
  if (requirePage) {
    throw new Error(
      `Changelog page ${page} does not exist. Cut the release page before you pack the production ZIP.`,
    );
  }
  const unreleased = join(changelogDir, "unreleased.mdx");
  if (!existsSync(unreleased)) {
    throw new Error(`Neither ${page} nor ${unreleased} exists.`);
  }
  return renderReleaseNotes({ core, source: readFileSync(unreleased, "utf8") });
}

export {
  coreVersion,
  isPluginEntry,
  NO_PLUGIN_CHANGES_LINE,
  parseBullets,
  RELEASE_NOTES_MAX_LENGTH,
  renderOpenAiReleaseNotes,
  renderReleaseNotes,
  stripMarkdown,
};
