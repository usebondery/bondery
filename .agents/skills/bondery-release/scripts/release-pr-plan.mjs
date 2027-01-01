/** Pure rules for the text and the content of a release pull request. No Git, no network. */

const RELEASE_TITLE_RE = /^chore: cut (?<version>\d+\.\d+\.\d+(?:-rc\.[1-9]\d*)?)(?:\s|$)/u;
const RELEASE_VERSION_RE = /^(?<base>\d+\.\d+\.\d+)(?:-rc\.[1-9]\d*)?$/u;
const PR_SUFFIX_RE = /\s*\(#(?<number>\d+)\)$/u;
const TITLE_PARTS_RE = /^(?<type>[a-z]+)(?:\((?<scope>[^)]*)\))?!?:\s*(?<outcome>.+)$/u;
const HTML_COMMENT_RE = /<!--[\s\S]*?-->/gu;
const HEADING_RE = /^#{2,6}\s/u;
const NOT_TESTED_RE = /not tested(?:\*\*)?:?(?:\*\*)?\s*(?<text>.*)$/iu;
const NOTHING_RE = /^(?:nothing|none)\b/iu;
const NEWLINE_RE = /\r?\n/u;
const DESTRUCTIVE_SQL_RE = /^\s*(?:DELETE|TRUNCATE|UPDATE|DROP|ALTER TABLE .*\bDROP)\b/imu;
const MIGRATION_RE = /^packages\/db\/prisma\/migrations\/(?<name>[^/]+)\/migration\.sql$/u;
const CHANGELOG_FILE_RE = /^docs\/changelog\/(?:unreleased\.mdx|meta\.json|\d+\.\d+\.\d+\.mdx)$/u;
const LIVE_EXTENSION_RECORD = "scripts/pkg/live-extension-version.json";

/** Files that `sync-version` writes. */
const VERSION_FILE_RES = [
  /^(?:(?:apps|packages)\/[^/]+\/)?package\.json$/u,
  /^apps\/mobile\/app\.config\.ts$/u,
  /^apps\/mobile\/android\/app\/build\.gradle$/u,
  /^server\.json$/u,
  /^llm-plugins\/claude\/\.claude-plugin\/plugin\.json$/u,
  /^llm-plugins\/openai\/plugin\.json$/u,
  /^packages\/helpers\/src\/globals\/paths\.ts$/u,
  /^deploy\/(?:ops|bondery)\/\.env\.example$/u,
  /^deploy\/bondery\/docker-compose[^/]*\.yml$/u,
];

const PATH_RISKS = [
  { area: "Settings", re: /^(?:scripts\/env\/env-manifest\.ts|.*runtimeConfig\.env\.ts)$/u },
  { area: "Scheduled jobs", re: /^apps\/api\/src\/lib\/jobs\/schedules\.ts$/u },
  { area: "Storage, database or proxy", re: /^deploy\/bondery\/(?!.*\.(?:md|example)$)/u },
  { area: "Mobile sync", re: /^packages\/schemas\/src\/sync\//u },
  { area: "Extension", re: /^apps\/chrome-extension\/(?!package\.json$)/u },
];

const GROUP_BY_TYPE = {
  chore: "### Internal",
  ci: "### Internal",
  deps: "### Dependencies",
  docs: "### Internal",
  refactor: "### Internal",
  security: "### Security",
  style: "### Internal",
  test: "### Internal",
};

const GROUP_HEADINGS = [
  "### Users will notice",
  "### Self-hosters and operations",
  "### Security",
  "### Dependencies",
  "### Internal",
];

/**
 * @typedef {{ sha: string; subject: string; files: { path: string; text?: string }[]; body?: string }} MergedCommit
 */

/** @param {string} title */
function releaseVersionOf(title) {
  return RELEASE_TITLE_RE.exec(title)?.groups?.["version"] ?? null;
}

/** @param {string} version */
function isReleaseVersion(version) {
  return RELEASE_VERSION_RE.test(version);
}

/** @param {string} version */
const isCandidate = (version) => version.includes("-rc.");

/** @param {string} subject */
function pullRequestOf(subject) {
  const number = PR_SUFFIX_RE.exec(subject)?.groups?.["number"];
  return number === undefined ? null : Number(number);
}

/**
 * How the text must name a commit: the pull request number, or the short hash without one.
 *
 * @param {MergedCommit} commit
 */
function referenceOf(commit) {
  const number = pullRequestOf(commit.subject);
  return number === null ? commit.sha.slice(0, 7) : `#${number}`;
}

/** @param {string} subject */
function groupOf(subject) {
  const parts = TITLE_PARTS_RE.exec(subject)?.groups;
  if (parts?.["scope"]?.startsWith("deps")) {
    return "### Dependencies";
  }
  return GROUP_BY_TYPE[parts?.["type"] ?? ""] ?? "### Users will notice";
}

/** @param {MergedCommit} commit */
function entryOf(commit) {
  const subject = commit.subject.replace(PR_SUFFIX_RE, "");
  const outcome = TITLE_PARTS_RE.exec(subject)?.groups?.["outcome"] ?? subject;
  return `- ${outcome.charAt(0).toUpperCase()}${outcome.slice(1)} (${referenceOf(commit)})`;
}

/** @param {string} text */
const asCell = (text) => text.replaceAll("|", "\\|");

/** @param {MergedCommit[]} commits */
function findRisks(commits) {
  const rows = [];
  for (const commit of commits) {
    const reference = referenceOf(commit);
    for (const file of commit.files) {
      const name = MIGRATION_RE.exec(file.path)?.groups?.["name"];
      if (name !== undefined) {
        const changesData = DESTRUCTIVE_SQL_RE.test(file.text ?? "");
        rows.push(
          `| Migration (${reference}) | \`${asCell(name)}\`${changesData ? " changes or deletes existing data" : ""} | ${changesData ? "No" : ""} | ${changesData ? "Database backup" : ""} |`,
        );
      }
    }
    for (const { area, re } of PATH_RISKS) {
      if (commit.files.some((file) => re.test(file.path))) {
        rows.push(`| ${area} (${reference}) | | | |`);
      }
    }
  }
  return rows;
}

/**
 * What a pull request says it did not test: the text of the line, or the first cells of the
 * table below it.
 *
 * @param {string} body
 */
function notTestedOf(body) {
  const lines = body.replace(HTML_COMMENT_RE, "").split(NEWLINE_RE);
  const index = lines.findIndex((line) => NOT_TESTED_RE.test(line));
  if (index === -1) {
    return "";
  }
  if (lines[index]?.trim().startsWith("|")) {
    const cells = [];
    for (const line of lines.slice(index + 2)) {
      if (!line.trim().startsWith("|")) {
        break;
      }
      cells.push(line.split("|")[1]?.trim() ?? "");
    }
    return cells.filter(Boolean).join("; ");
  }
  const text = NOT_TESTED_RE.exec(lines[index] ?? "")?.groups?.["text"]?.trim() ?? "";
  return NOTHING_RE.test(text) ? "" : text;
}

/**
 * The lines below `heading`, up to the next heading.
 *
 * @param {string} body
 * @param {string} heading
 */
function linesBelow(body, heading) {
  const lines = body.split(NEWLINE_RE);
  const start = lines.indexOf(heading);
  if (start === -1) {
    return [];
  }
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => HEADING_RE.test(line));
  return end === -1 ? rest : rest.slice(0, end);
}

/**
 * The open boxes of an earlier RC. "Always" is not copied, because each RC repeats it.
 *
 * @param {string} body
 */
function openBetaBoxesOf(body) {
  return ["### For this cut", "### Still open from earlier RCs"]
    .flatMap((heading) => linesBelow(body.replace(HTML_COMMENT_RE, ""), heading))
    .filter((line) => line.startsWith("- [ ] "));
}

/**
 * Put `added` below `heading`. A heading with nothing below it goes away when `dropEmpty` is set.
 *
 * @param {string} template
 * @param {string} heading
 * @param {string[]} added
 * @param {{ dropEmpty?: boolean }} [options]
 */
function fillSection(template, heading, added, { dropEmpty = false } = {}) {
  const lines = template.split("\n");
  const start = lines.indexOf(heading);
  if (start === -1) {
    throw new Error(
      `The template has no "${heading}" heading. Add it to the template, or change release-pr-plan.mjs.`,
    );
  }
  const next = lines.findIndex((line, index) => index > start && HEADING_RE.test(line));
  const end = next === -1 ? lines.length : next;
  if (added.length === 0 && dropEmpty) {
    return [...lines.slice(0, start), ...lines.slice(end)].join("\n");
  }
  const kept = lines.slice(start, end).join("\n").trimEnd();
  const separator = added[0]?.startsWith("|") ? "\n" : "\n\n";
  const filled = added.length === 0 ? kept : `${kept}${separator}${added.join("\n")}`;
  return `${[...lines.slice(0, start), filled, "", ...lines.slice(end)].join("\n").trimEnd()}\n`;
}

/**
 * Fill the RC template. The author still writes the summary, the risks and the test steps.
 *
 * @param {{ template: string; commits: MergedCommit[]; earlierBodies: string[]; previousTag: string }} input
 */
function draftCandidate({ commits, earlierBodies, previousTag, template }) {
  let text = template.replace("vPREVIOUS...main", `${previousTag}...main`);
  for (const heading of GROUP_HEADINGS) {
    const entries = commits.filter((commit) => groupOf(commit.subject) === heading).map(entryOf);
    text = fillSection(text, heading, entries, { dropEmpty: true });
  }
  text = fillSection(text, "## Risks and one-way steps", findRisks(commits));

  const tests = commits
    .map((commit) => ({ commit, gap: notTestedOf(commit.body ?? "") }))
    .filter(({ gap }) => gap.length > 0)
    .map(
      ({ commit, gap }) =>
        `- [ ] ${referenceOf(commit)}: do this → expect this <!-- Not tested: ${gap} -->`,
    );
  text = fillSection(text, "### For this cut", tests);
  const open = [...new Set(earlierBodies.flatMap(openBetaBoxesOf))];
  return fillSection(text, "### Still open from earlier RCs", open, { dropEmpty: true });
}

/**
 * Fill the production template.
 *
 * @param {{ template: string; commits: MergedCommit[]; earlierBodies: string[]; previousTag: string }} input
 */
function draftProduction({ commits, earlierBodies, previousTag, template }) {
  let text = template.replace("vX.Y.Z-rc.N (#N)", previousTag);
  text = fillSection(text, "## Merged after the last RC", commits.map(entryOf), {
    dropEmpty: true,
  });
  const risks = earlierBodies.flatMap((body) =>
    linesBelow(body, "## Risks and one-way steps")
      .filter((line) => line.startsWith("|"))
      .slice(2),
  );
  return fillSection(text, "## Risks and one-way steps", [...new Set(risks)]);
}

/**
 * Problems of a release pull request, each with its fix.
 *
 * @param {{ version: string; body: string; commits: MergedCommit[]; changes: { path: string; lines: string[] }[] }} input
 */
function checkRelease({ body, changes, commits, version }) {
  const problems = [];
  const text = body.replace(HTML_COMMENT_RE, "");
  for (const commit of commits) {
    const reference = referenceOf(commit);
    if (!new RegExp(`${RegExp.escape(reference)}(?![0-9a-f])`, "u").test(text)) {
      problems.push(
        `${reference} is merged but not in the description: "${commit.subject}". Add it to the list of changes.`,
      );
    }
  }

  const base = RELEASE_VERSION_RE.exec(version)?.groups?.["base"] ?? version;
  for (const { lines, path } of changes) {
    if (path === LIVE_EXTENSION_RECORD || (!isCandidate(version) && CHANGELOG_FILE_RE.test(path))) {
      continue;
    }
    if (VERSION_FILE_RES.every((re) => !re.test(path))) {
      problems.push(
        `${path} is not a version file. Move this change to its own pull request and merge it before the cut.`,
      );
      continue;
    }
    const other = lines.find(
      (line) =>
        line.trim() !== "" && !line.includes(base) && !line.includes("MIN_EXTENSION_VERSION"),
    );
    if (other !== undefined) {
      problems.push(
        `${path} adds a line that is not the version: "${other.trim()}". Move it to its own pull request.`,
      );
    }
  }
  return problems;
}

export {
  checkRelease,
  draftCandidate,
  draftProduction,
  findRisks,
  isCandidate,
  isReleaseVersion,
  notTestedOf,
  openBetaBoxesOf,
  pullRequestOf,
  referenceOf,
  releaseVersionOf,
};
