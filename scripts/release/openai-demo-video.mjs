#!/usr/bin/env node
/**
 * Records the OpenAI review demo video with ffmpeg (Windows, Desktop Duplication).
 *
 *   node scripts/release/openai-demo-video.mjs start <clip> [--area x,y,width,height]
 *   node scripts/release/openai-demo-video.mjs stop
 *   node scripts/release/openai-demo-video.mjs finish <edit.json>
 *
 * `start` stays in the foreground until `stop` runs in a second shell. All files
 * go to `.temp/openai-demo/`.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const WORK_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../.temp/openai-demo");
const CLIPS_DIR = join(WORK_DIR, "clips");
const LOCK_FILE = join(WORK_DIR, "recording");
const STOP_FILE = join(WORK_DIR, "stop");
const OUTPUT_FILE = join(WORK_DIR, "openai-demo.mp4");

const FRAME_RATE = 30;
const MAX_CLIP_SECONDS = 900;
const WIDTH = 1920;
const HEIGHT = 1200;
const CLIP_NAME = /^[a-z0-9-]+$/u;

/** Path of one recorded clip. Matroska stays readable if the recorder is killed. */
function clipPath(name) {
  if (!CLIP_NAME.test(name ?? "")) {
    throw new Error(`Clip name must use a-z, 0-9 and "-": ${name}`);
  }
  return join(CLIPS_DIR, `${name}.mkv`);
}

function wholeNumbers(values, label) {
  if (values.some((value) => !Number.isInteger(value) || value < 0)) {
    throw new Error(`${label} needs whole numbers of zero or more: ${values.join(",")}`);
  }
  return values;
}

/** ffmpeg arguments that capture the primary screen, or one area of it. */
function captureArgs(output, area) {
  let source = `ddagrab=framerate=${FRAME_RATE}`;
  if (area) {
    const [x, y, width, height] = wholeNumbers(area.split(",").map(Number), "--area");
    source += `:offset_x=${x}:offset_y=${y}:video_size=${width}x${height}`;
  }
  return [
    "-hide_banner",
    "-loglevel",
    "warning",
    "-y",
    "-filter_complex",
    `${source},hwdownload,format=bgra,format=yuv420p`,
    "-t",
    String(MAX_CLIP_SECONDS),
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-crf",
    "18",
    output,
  ];
}

/**
 * ffmpeg arguments that trim, mask and join clips into one MP4.
 * `edit.clips[]` is `{ clip, start?, end?, masks?: [{ x, y, w, h }] }`.
 * Times are seconds; mask coordinates are pixels of the recorded clip.
 */
function finishArgs(edit, output) {
  if (!edit.clips?.length) {
    throw new Error("The edit list has no clips.");
  }
  const inputs = edit.clips.flatMap(({ clip, start, end }) => [
    ...(start === undefined ? [] : ["-ss", String(start)]),
    ...(end === undefined ? [] : ["-to", String(end)]),
    "-i",
    clipPath(clip),
  ]);
  const chains = edit.clips.map(({ masks = [] }, index) => {
    const boxes = masks.map(({ x, y, w, h }) => {
      wholeNumbers([x, y, w, h], "A mask");
      return `drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=black:t=fill`;
    });
    const filters = [
      ...boxes,
      `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=decrease`,
      `pad=${WIDTH}:${HEIGHT}:(ow-iw)/2:(oh-ih)/2`,
      `fps=${FRAME_RATE}`,
      "setsar=1",
      "format=yuv420p",
    ];
    return `[${index}:v]${filters.join(",")}[v${index}]`;
  });
  const labels = edit.clips.map((_, index) => `[v${index}]`).join("");
  const graph = `${chains.join(";")};${labels}concat=n=${edit.clips.length}:v=1:a=0[out]`;
  return [
    "-hide_banner",
    "-loglevel",
    "warning",
    "-y",
    ...inputs,
    "-filter_complex",
    graph,
    "-map",
    "[out]",
    "-c:v",
    "libx264",
    "-preset",
    "slow",
    "-crf",
    "20",
    "-movflags",
    "+faststart",
    output,
  ];
}

async function runFfmpeg(args, onStart) {
  const ffmpeg = spawn("ffmpeg", args, { stdio: ["pipe", "inherit", "inherit"] });
  const done = once(ffmpeg, "exit");
  onStart?.(ffmpeg);
  const [code] = await done;
  if (code !== 0) {
    throw new Error(`ffmpeg failed with exit code ${code}.`);
  }
}

async function record(name, area) {
  const output = clipPath(name);
  const args = captureArgs(output, area);
  mkdirSync(CLIPS_DIR, { recursive: true });
  if (existsSync(LOCK_FILE)) {
    throw new Error(`A recording is running. If it is not, delete ${LOCK_FILE}.`);
  }
  rmSync(STOP_FILE, { force: true });
  writeFileSync(LOCK_FILE, name);
  let poll;
  try {
    await runFfmpeg(args, (ffmpeg) => {
      console.log(`Recording ${name}.`);
      poll = setInterval(() => {
        if (existsSync(STOP_FILE)) {
          clearInterval(poll);
          // "q" lets ffmpeg close the file.
          ffmpeg.stdin.end("q");
        }
      }, 200);
    });
    console.log(`Saved ${output}`);
  } finally {
    clearInterval(poll);
    rmSync(STOP_FILE, { force: true });
    rmSync(LOCK_FILE, { force: true });
  }
}

async function stopRecording() {
  if (!existsSync(LOCK_FILE)) {
    throw new Error("No recording is running.");
  }
  writeFileSync(STOP_FILE, "");
  const deadline = Date.now() + 15_000;
  while (existsSync(LOCK_FILE)) {
    if (Date.now() > deadline) {
      throw new Error(`The recorder did not stop. Delete ${LOCK_FILE} if it is gone.`);
    }
    // biome-ignore lint/performance/noAwaitInLoops: each check must follow the wait.
    await sleep(200);
  }
  console.log("Stopped.");
}

async function finishVideo(editFile) {
  if (!editFile) {
    throw new Error("finish needs an edit list: finish <edit.json>");
  }
  const edit = JSON.parse(readFileSync(editFile, "utf8"));
  mkdirSync(WORK_DIR, { recursive: true });
  await runFfmpeg(finishArgs(edit, OUTPUT_FILE));
  console.log(`Saved ${OUTPUT_FILE}`);
}

async function main([command, target, flag, value]) {
  if (command === "start") {
    await record(target, flag === "--area" ? value : undefined);
  } else if (command === "stop") {
    await stopRecording();
  } else if (command === "finish") {
    await finishVideo(target);
  } else {
    throw new Error("Usage: openai-demo-video.mjs start <clip> | stop | finish <edit.json>");
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

export { captureArgs, finishArgs };
