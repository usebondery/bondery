#!/usr/bin/env node
/**
 * Builds the wireframe board of a flow and checks it.
 *
 *   pnpm run wireframe -- login          one board, or more names for more boards
 *   pnpm run wireframe -- --list         the boards and their status
 *
 * How to write a board: `.agents/skills/bondery-wireframes/SKILL.md`.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { captureScenes } from "../../design/kit/capture.mjs";
import { checkBoard } from "../../design/kit/check.mjs";
import { listFlows, loadFlow } from "../../design/kit/flows.mjs";
import { placeImages } from "../../design/kit/images.mjs";
import { buildPage } from "../../design/kit/page.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const SCRATCH_DIR = join(ROOT, ".temp", "wireframes");

async function printList() {
  const flows = await Promise.all(listFlows().map(async (name) => [name, await loadFlow(name)]));
  for (const [name, { status, title }] of flows) {
    console.log(`${name.padEnd(16)} ${status.padEnd(10)} ${title}`);
  }
}

async function buildBoard(name, outputDir) {
  const flow = await loadFlow(name);
  const sceneProblems = flow.scenes ? await captureScenes(name, flow.scenes) : [];
  // A chat keeps its pages, so each run needs a name of its own.
  const run = `wireframe-${name}-${randomBytes(2).toString("hex")}`;
  const file = `${run}.html`;
  const path = join(outputDir, file);
  writeFileSync(path, await placeImages(buildPage(flow), outputDir, run));
  const { previews, problems } = await checkBoard(path, (index) =>
    join(SCRATCH_DIR, `${name}-${index}.png`),
  );
  return {
    file,
    name,
    path,
    previews,
    problems: [...sceneProblems, ...problems],
    title: flow.title,
  };
}

function report({ file, name, path, previews, problems, title }, isChat) {
  console.log(`${problems.length === 0 ? "ok" : "!!"} ${name}`);
  for (const problem of problems) {
    console.log(`   ${problem}`);
  }
  console.log(
    `   Look at it first: ${previews.map((preview) => relative(ROOT, preview)).join(", ")}`,
  );
  console.log(
    isChat
      ? `   Show it in the chat with this line:\n::orca-visual{file="${file}" title="${title}"}`
      : `   Open it in a browser: ${path}`,
  );
}

async function buildBoards(names) {
  const unknown = names.filter((name) => !listFlows().includes(name));
  if (unknown.length > 0) {
    console.error(`No board "${unknown.join('", "')}". There are: ${listFlows().join(", ")}.`);
    return false;
  }
  // biome-ignore lint/suspicious/noUndeclaredEnvVars: set by Orca for a chat, not a turbo task input
  const chatDir = process.env.ORCA_CHAT_SCRATCH_DIR;
  const outputDir = chatDir ?? SCRATCH_DIR;
  mkdirSync(outputDir, { recursive: true });
  mkdirSync(SCRATCH_DIR, { recursive: true });
  const boards = await Promise.all(names.map((name) => buildBoard(name, outputDir)));
  for (const board of boards) {
    report(board, chatDir !== undefined);
  }
  return boards.every(({ problems }) => problems.length === 0);
}

const boardNames = process.argv.slice(2).filter((argument) => argument !== "--");
if (boardNames.length === 0 || boardNames.includes("--list")) {
  await printList();
} else {
  process.exitCode = (await buildBoards(boardNames)) ? 0 : 1;
}
