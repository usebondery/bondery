/**
 * Verify a Bondery OpenAI plugin ZIP against the committed `llm-plugins/openai` folder.
 *
 * A ZIP passes when it meets the OpenAI package rules (entry, size and path limits, regular files
 * only, no encryption, one plugin root), when each CRC matches, and when its files equal the
 * committed folder. `plugin.json` may differ in one place only: `release_notes`, which the
 * builder adds at pack time. The ban list repeats the rules from `openai-package.md`.
 */
import { stringifyJson } from "../../pkg/llm-plugins/json-format.mjs";
import {
  entryKind,
  isEncrypted,
  OPENAI_ZIP_LIMITS,
  pathProblem,
  readCentralDirectory,
  readEntryData,
} from "../../pkg/llm-plugins/zip.mjs";

/** OpenAI accepts at most this many characters in `release_notes`. */
const RELEASE_NOTES_LIMIT = 4000;

const MANIFEST = "plugin.json";
const BANNED_PATH_PARTS = ["hooks", ".codex-plugin"];
const BANNED_BASENAMES = [".app.json", ".mcp.json"];
const BANNED_JSON_TEXT = ["userConfig", ".codex-plugin"];
const TRAILING_SLASH_RE = /\/$/u;
const SKILL_FILE_RE = /^skills\/[^/]+\/SKILL\.md$/u;

function isBinary(name) {
  return name.endsWith(".png");
}

function stripReleaseNotes(manifest) {
  const copy = structuredClone(manifest);
  const publication = copy.extensions?.["com.openai"]?.publication;
  if (publication && "release_notes" in publication) {
    delete publication.release_notes;
  }
  return copy;
}

/**
 * @param {unknown} value
 * @returns {unknown}
 */
function asUnknown(value) {
  return value;
}

function readManifest(text, problems) {
  try {
    return asUnknown(JSON.parse(text));
  } catch (error) {
    problems.push(`${MANIFEST} is not valid JSON: ${error.message}`);
    return null;
  }
}

function checkEntryRules(entries, zipBytes, problems) {
  const limits = OPENAI_ZIP_LIMITS;
  if (zipBytes > limits.maxArchiveBytes) {
    problems.push(`The ZIP is ${zipBytes} bytes. OpenAI accepts ${limits.maxArchiveBytes}.`);
  }
  if (entries.length > limits.maxEntries) {
    problems.push(`The ZIP has ${entries.length} entries. OpenAI accepts ${limits.maxEntries}.`);
  }
  const seen = new Set();
  let extracted = 0;
  for (const entry of entries) {
    extracted += entry.size;
    if (entry.size > limits.maxEntryBytes) {
      problems.push(
        `${entry.name} is ${entry.size} bytes. OpenAI accepts ${limits.maxEntryBytes} per entry.`,
      );
    }
    const kind = entryKind(entry);
    if (kind === "other") {
      problems.push(`${entry.name} is not a regular file or a directory (a link or a device).`);
    }
    if (isEncrypted(entry)) {
      problems.push(`${entry.name} is encrypted.`);
    }
    const problem = pathProblem(
      kind === "directory" ? entry.name.replace(TRAILING_SLASH_RE, "") : entry.name,
    );
    if (problem) {
      problems.push(`${JSON.stringify(entry.name)}: ${problem}.`);
    }
    if (seen.has(entry.name)) {
      problems.push(`${entry.name} appears twice.`);
    }
    seen.add(entry.name);
  }
  if (extracted > limits.maxExtractedBytes) {
    problems.push(
      `The ZIP extracts to ${extracted} bytes. OpenAI accepts ${limits.maxExtractedBytes}.`,
    );
  }
}

function checkBans(name, text, problems) {
  const base = name.split("/").at(-1) ?? name;
  for (const part of BANNED_PATH_PARTS) {
    if (name.includes(part)) {
      problems.push(`${name}: a path must not contain "${part}".`);
    }
  }
  if (BANNED_BASENAMES.includes(base)) {
    problems.push(`${name}: ${base} must not be in the OpenAI package.`);
  }
  if (name !== MANIFEST && base === MANIFEST) {
    problems.push(`${name}: the ZIP must hold exactly one plugin root.`);
  }
  if (text === null) {
    return;
  }
  if (text.includes("clientSecret")) {
    problems.push(`${name}: must not contain "clientSecret".`);
  }
  if (name.endsWith(".json")) {
    for (const banned of BANNED_JSON_TEXT) {
      if (text.includes(banned)) {
        problems.push(`${name}: must not contain "${banned}".`);
      }
    }
  }
  if (SKILL_FILE_RE.test(name) && text.includes("Claude")) {
    problems.push(`${name}: a skill body must not contain the word Claude.`);
  }
}

function checkAgainstCommitted(name, data, committed, problems) {
  const expected = committed.get(name);
  if (!expected) {
    problems.push(`${name} is in the ZIP but not in llm-plugins/openai.`);
    return;
  }
  if (name === MANIFEST) {
    return;
  }
  if (!data.equals(expected)) {
    problems.push(`${name} differs from llm-plugins/openai.`);
  }
}

function checkManifest(data, committed, requireReleaseNotes, problems) {
  const manifest = readManifest(data.toString("utf8"), problems);
  if (!manifest) {
    return { demoRecordingUrl: false, releaseNotes: null, version: null };
  }
  const extension = manifest.extensions?.["com.openai"];
  const notes = extension?.publication?.release_notes ?? null;
  if (notes !== null && (typeof notes !== "string" || notes.trim() === "")) {
    problems.push("publication.release_notes must be a non-empty string.");
  } else if (typeof notes === "string" && notes.length > RELEASE_NOTES_LIMIT) {
    problems.push(
      `publication.release_notes is ${notes.length} characters. OpenAI accepts ${RELEASE_NOTES_LIMIT}.`,
    );
  } else if (notes === null && requireReleaseNotes) {
    problems.push("publication.release_notes is missing. Pack the ZIP with --release-notes.");
  }
  const expected = committed.get(MANIFEST);
  if (expected && stringifyJson(stripReleaseNotes(manifest)) !== expected.toString("utf8")) {
    problems.push(
      `${MANIFEST} differs from llm-plugins/openai/${MANIFEST} beyond publication.release_notes.`,
    );
  }
  return {
    demoRecordingUrl: Boolean(extension?.review?.demo_recording_url),
    releaseNotes: typeof notes === "string" ? notes : null,
    version: typeof manifest.version === "string" ? manifest.version : null,
  };
}

/**
 * Check a ZIP. Returns every problem found as a plain sentence, plus facts for a job summary.
 *
 * @param {{ zip: Buffer, committed: Map<string, Buffer>, requireReleaseNotes?: boolean }} options
 * @returns {{ problems: string[], facts: { entries: number, archiveBytes: number,
 *   extractedBytes: number, version: string | null, releaseNotes: string | null,
 *   demoRecordingUrl: boolean } }}
 */
function verifyOpenAiZip({ zip, committed, requireReleaseNotes = false }) {
  const problems = [];
  const facts = {
    archiveBytes: zip.length,
    demoRecordingUrl: false,
    entries: 0,
    extractedBytes: 0,
    releaseNotes: null,
    version: null,
  };
  let entries;
  try {
    entries = readCentralDirectory(zip);
  } catch (error) {
    return { facts, problems: [error.message] };
  }
  facts.entries = entries.length;
  facts.extractedBytes = entries.reduce((total, entry) => total + entry.size, 0);
  checkEntryRules(entries, zip.length, problems);

  const present = new Set();
  for (const entry of entries) {
    if (entryKind(entry) !== "file") {
      continue;
    }
    present.add(entry.name);
    let data;
    try {
      data = readEntryData(zip, entry);
    } catch (error) {
      problems.push(error.message);
      continue;
    }
    checkBans(entry.name, isBinary(entry.name) ? null : data.toString("utf8"), problems);
    checkAgainstCommitted(entry.name, data, committed, problems);
    if (entry.name === MANIFEST) {
      Object.assign(facts, checkManifest(data, committed, requireReleaseNotes, problems));
    }
  }
  for (const name of committed.keys()) {
    if (!present.has(name)) {
      problems.push(`${name} is in llm-plugins/openai but not in the ZIP.`);
    }
  }
  if (!present.has(MANIFEST)) {
    problems.push(`${MANIFEST} is missing from the ZIP root.`);
  }
  return { facts, problems };
}

export { RELEASE_NOTES_LIMIT, verifyOpenAiZip };
