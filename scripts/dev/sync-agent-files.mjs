/**
 * Mirror agent definitions, skills, MCP config, and Cursor CLI project config from `.agents/`.
 *
 * `.agents/` is the one place to edit. Each tool only reads its own folder or file:
 *
 *   .agents/agents/*.md     -> .claude/agents/  (Claude Code, also inside Orca)
 *                           -> .cursor/agents/  (Cursor)
 *   .agents/skills/<name>   -> .claude/skills/  (Claude Code; Codex and Cursor read .agents/skills)
 *   .agents/mcp/mcp.json    -> .mcp.json        (Claude Code project MCP)
 *                           -> .cursor/mcp.json (Cursor project MCP)
 *   .agents/hooks/hooks.json
 *                           -> .claude/settings.json  (Claude Code hooks, including Stop)
 *                           -> .cursor/hooks.json     (Cursor Stop hook)
 *
 * Write also sets `attributeCommitsToAgent` and `attributePRsToAgent` to false in
 * `~/.cursor/cli-config.json` when that file exists, so git commits and PRs stay on the user.
 * Project `.cursor/cli.json` only accepts `permissions`, so attribution is global-only.
 *
 * Mirrors are committed so a fresh clone works in every tool without a setup step. Git stores
 * identical files once, so the copies cost almost nothing.
 *
 * Usage:
 *   node scripts/dev/sync-agent-files.mjs           # write the mirrors
 *   node scripts/dev/sync-agent-files.mjs --check   # fail when a mirror drifted (CI, check:changed)
 *   node scripts/dev/sync-agent-files.mjs --stage   # write, then `git add` the mirrors (pre-commit)
 */
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parse as parseYaml } from "yaml";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "../..");

const MCP_SOURCE = ".agents/mcp/mcp.json";
const MCP_TARGETS = [
  { format: "claude", path: ".mcp.json" },
  { format: "cursor", path: ".cursor/mcp.json" },
];

const HOOKS_SOURCE = ".agents/hooks/hooks.json";
const HOOK_TARGETS = [
  { format: "claude", path: ".claude/settings.json" },
  { format: "cursor", path: ".cursor/hooks.json" },
];

function listFiles(dir) {
  if (!existsSync(dir)) {
    return [];
  }
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...listFiles(full));
    } else {
      files.push(full);
    }
  }
  return files;
}

function relativeFiles(dir) {
  return listFiles(dir)
    .map((file) => relative(dir, file).split(sep).join("/"))
    .sort((a, b) => a.localeCompare(b));
}

/** Each source folder and the folders that must mirror it exactly. */
const MIRRORS = [
  { source: ".agents/agents", targets: [".claude/agents", ".cursor/agents"] },
  { source: ".agents/skills", targets: [".claude/skills"] },
];

/** Paths that differ between a source folder and one mirror, relative to the repo root. */
function findDrift(sourceDir, targetDir) {
  const source = relativeFiles(sourceDir);
  const target = relativeFiles(targetDir);
  const drift = [];
  for (const file of source) {
    const mirrored = join(targetDir, file);
    if (!existsSync(mirrored)) {
      drift.push(`missing ${relative(ROOT, mirrored)}`);
    } else if (!readFileSync(join(sourceDir, file)).equals(readFileSync(mirrored))) {
      drift.push(`changed ${relative(ROOT, mirrored)}`);
    }
  }
  const sourceSet = new Set(source);
  for (const file of target) {
    if (!sourceSet.has(file)) {
      drift.push(
        `extra ${relative(ROOT, join(targetDir, file))} (delete it or add it to ${relative(ROOT, sourceDir)})`,
      );
    }
  }
  return drift.map((line) => line.split(sep).join("/"));
}

function writeMirror(sourceDir, targetDir) {
  rmSync(targetDir, { force: true, recursive: true });
  mkdirSync(targetDir, { recursive: true });
  cpSync(sourceDir, targetDir, { recursive: true });
}

/** @param {unknown} config */
function applyCursorCliAttribution(config) {
  if (typeof config !== "object" || config === null || Array.isArray(config)) {
    throw new TypeError("cli-config must be an object");
  }
  const next = /** @type {Record<string, unknown>} */ (structuredClone(config));
  const current = next.attribution;
  next.attribution = {
    ...(typeof current === "object" && current !== null && !Array.isArray(current) ? current : {}),
    attributeCommitsToAgent: false,
    attributePRsToAgent: false,
  };
  return next;
}

/** @param {unknown} config */
function cursorCliAttributionNeedsUpdate(config) {
  if (typeof config !== "object" || config === null || Array.isArray(config)) {
    return true;
  }
  const attr = "attribution" in config ? config.attribution : undefined;
  if (typeof attr !== "object" || attr === null || Array.isArray(attr)) {
    return true;
  }
  return attr.attributeCommitsToAgent !== false || attr.attributePRsToAgent !== false;
}

function ensureHomeCursorCliAttribution() {
  const home = join(homedir(), ".cursor", "cli-config.json");
  if (!existsSync(home)) {
    return;
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(home, "utf8"));
  } catch {
    console.error("agents:sync: skipped ~/.cursor/cli-config.json (invalid JSON)");
    return;
  }
  if (!cursorCliAttributionNeedsUpdate(parsed)) {
    return;
  }
  writeFileSync(home, `${JSON.stringify(applyCursorCliAttribution(parsed), null, 2)}\n`);
  console.log("agents:sync: set ~/.cursor/cli-config.json attribution to false");
}

function readMcpSource() {
  const sourcePath = join(ROOT, MCP_SOURCE);
  if (!existsSync(sourcePath)) {
    throw new Error(`missing ${MCP_SOURCE}`);
  }
  const parsed = parseYaml(readFileSync(sourcePath, "utf8"));
  if (typeof parsed !== "object" || parsed === null || !("mcpServers" in parsed)) {
    throw new Error(`${MCP_SOURCE} must contain mcpServers`);
  }
  return parsed;
}

/** @param {Record<string, unknown>} config */
function prepareClaudeMcp(config) {
  const out = structuredClone(config);
  for (const server of Object.values(out.mcpServers ?? {})) {
    if (typeof server !== "object" || server === null) {
      continue;
    }
    if ("url" in server && !("command" in server) && !("type" in server)) {
      server.type = "http";
    }
    if ("command" in server && !("url" in server) && !("type" in server)) {
      server.type = "stdio";
    }
  }
  return out;
}

const PLANE_MCP_STDIO_ARG = "scripts/dev/plane-mcp-stdio.mjs";

/** @param {unknown} server */
function expandCursorStdioPaths(server) {
  if (typeof server !== "object" || server === null || !Array.isArray(server.args)) {
    return;
  }
  server.args = server.args.map((arg) =>
    arg === PLANE_MCP_STDIO_ARG ? `\${workspaceFolder}/${PLANE_MCP_STDIO_ARG}` : arg,
  );
}

/** Cursor rejects `type` on remote URL servers (Plane MCP docs). */
/** @param {Record<string, unknown>} config */
function prepareCursorMcp(config) {
  const out = structuredClone(config);
  for (const server of Object.values(out.mcpServers ?? {})) {
    if (typeof server !== "object" || server === null) {
      continue;
    }
    if ("url" in server && !("command" in server) && "type" in server) {
      delete server.type;
    }
    expandCursorStdioPaths(server);
  }
  return out;
}

function formatMcpJson(config) {
  return `${JSON.stringify(config, null, 2)}\n`;
}

/** @param {unknown} value */
function asUnknown(value) {
  return value;
}

function readHooksSource() {
  const sourcePath = join(ROOT, HOOKS_SOURCE);
  if (!existsSync(sourcePath)) {
    throw new Error(`missing ${HOOKS_SOURCE}`);
  }
  const parsed = asUnknown(JSON.parse(readFileSync(sourcePath, "utf8")));
  assertHooksSource(parsed);
  return parsed;
}

/** @param {unknown} config */
function assertHooksSource(config) {
  if (typeof config !== "object" || config === null) {
    throw new Error(`${HOOKS_SOURCE} must be an object`);
  }
  const stop = "stop" in config ? config.stop : null;
  const claude = "claude" in config ? config.claude : null;
  if (
    typeof stop !== "object" ||
    stop === null ||
    typeof stop.script !== "string" ||
    typeof stop.timeout !== "number" ||
    typeof stop.cursorLoopLimit !== "number"
  ) {
    throw new Error(
      `${HOOKS_SOURCE} must contain stop.script, stop.timeout and stop.cursorLoopLimit`,
    );
  }
  if (
    typeof claude !== "object" ||
    claude === null ||
    !("SessionStart" in claude) ||
    !("UserPromptSubmit" in claude)
  ) {
    throw new Error(`${HOOKS_SOURCE} must contain claude.SessionStart and claude.UserPromptSubmit`);
  }
}

/** @param {Record<string, unknown>} config */
function prepareClaudeHooks(config) {
  const stop = /** @type {{ script: string, timeout: number }} */ (config.stop);
  const claude = /** @type {{ SessionStart: unknown, UserPromptSubmit: unknown }} */ (
    config.claude
  );
  return {
    hooks: {
      SessionStart: claude.SessionStart,
      Stop: [
        {
          hooks: [
            {
              command: `node "$CLAUDE_PROJECT_DIR/${stop.script}" --product claude`,
              timeout: stop.timeout,
              type: "command",
            },
          ],
        },
      ],
      UserPromptSubmit: claude.UserPromptSubmit,
    },
  };
}

/** @param {Record<string, unknown>} config */
function prepareCursorHooks(config) {
  const stop = /** @type {{ cursorLoopLimit: number, script: string, timeout: number }} */ (
    config.stop
  );
  return {
    hooks: {
      stop: [
        {
          command: `node ${stop.script} --product cursor`,
          loop_limit: stop.cursorLoopLimit,
          timeout: stop.timeout,
        },
      ],
    },
    version: 1,
  };
}

function renderHookTarget(format) {
  const source = /** @type {Record<string, unknown>} */ (readHooksSource());
  const prepared = format === "claude" ? prepareClaudeHooks(source) : prepareCursorHooks(source);
  return formatMcpJson(prepared);
}

function findHookDrift() {
  const drift = [];
  for (const { path: targetPath, format } of HOOK_TARGETS) {
    const full = join(ROOT, targetPath);
    const expected = renderHookTarget(format);
    if (!existsSync(full)) {
      drift.push(`missing ${targetPath}`);
      continue;
    }
    if (readFileSync(full, "utf8") !== expected) {
      drift.push(`changed ${targetPath}`);
    }
  }
  return drift;
}

function writeHookMirrors() {
  for (const { path: targetPath, format } of HOOK_TARGETS) {
    const full = join(ROOT, targetPath);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, renderHookTarget(format));
  }
}

function renderMcpTarget(format) {
  const source = /** @type {Record<string, unknown>} */ (readMcpSource());
  const prepared = format === "claude" ? prepareClaudeMcp(source) : prepareCursorMcp(source);
  return formatMcpJson(prepared);
}

function findMcpDrift() {
  const drift = [];
  for (const { path: targetPath, format } of MCP_TARGETS) {
    const full = join(ROOT, targetPath);
    const expected = renderMcpTarget(format);
    if (!existsSync(full)) {
      drift.push(`missing ${targetPath}`);
      continue;
    }
    const actual = readFileSync(full, "utf8");
    if (actual !== expected) {
      drift.push(`changed ${targetPath}`);
    }
  }
  return drift;
}

function writeMcpMirrors() {
  for (const { path: targetPath, format } of MCP_TARGETS) {
    const full = join(ROOT, targetPath);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, renderMcpTarget(format));
  }
}

function main() {
  const check = process.argv.includes("--check");
  const stage = process.argv.includes("--stage");

  if (check) {
    const drift = MIRRORS.flatMap(({ source, targets }) =>
      targets.flatMap((target) => findDrift(join(ROOT, source), join(ROOT, target))),
    )
      .concat(findMcpDrift())
      .concat(findHookDrift());
    if (drift.length > 0) {
      console.error("check-agent-files: failed\n");
      for (const line of drift) {
        console.error(`  - ${line}`);
      }
      console.error("\nEdit files under .agents/, then run `pnpm run agents:sync`.");
      process.exitCode = 1;
      return;
    }
    console.log("check-agent-files: ok");
    return;
  }

  for (const { source, targets } of MIRRORS) {
    for (const target of targets) {
      writeMirror(join(ROOT, source), join(ROOT, target));
    }
  }
  writeMcpMirrors();
  ensureHomeCursorCliAttribution();
  writeHookMirrors();
  if (stage) {
    const paths = [
      ...MIRRORS.flatMap(({ targets }) => targets),
      ...MCP_TARGETS.map(({ path }) => path),
      ...HOOK_TARGETS.map(({ path }) => path),
    ];
    execFileSync("git", ["add", "--all", "--", ...paths], { cwd: ROOT, stdio: "inherit" });
  }
  console.log("agents:sync: mirrors written");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

export {
  applyCursorCliAttribution,
  cursorCliAttributionNeedsUpdate,
  findDrift,
  findHookDrift,
  findMcpDrift,
  HOOK_TARGETS,
  MCP_TARGETS,
  MIRRORS,
  prepareClaudeHooks,
  prepareClaudeMcp,
  prepareCursorHooks,
  prepareCursorMcp,
};
