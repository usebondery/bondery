/**
 * Adds the demo story to `export-files/` and packs `bondery-sample-export.zip`.
 *
 * Needs no running API. Run it after any other script that rewrites `export-files/`;
 * `demo-story.test.mjs` fails when the committed ZIP lacks the story.
 *
 * Usage:
 *   node packages/tests/sample-data/bondery/build-sample-zip.mjs
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import AdmZip from "adm-zip";

import { applyDemoStory } from "./demo-story.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(ROOT, "export-files");
const AVATARS_DIR = path.join(OUT_DIR, "avatars");
const ZIP_PATH = path.join(ROOT, "bondery-sample-export.zip");

/**
 * @param {unknown} value
 * @returns {unknown}
 */
function asUnknown(value) {
  return value;
}

async function readExportFile(name) {
  return [name, asUnknown(JSON.parse(await readFile(path.join(OUT_DIR, name), "utf8")))];
}

async function buildSampleZip() {
  const names = (await readdir(OUT_DIR)).filter((name) => name.endsWith(".json")).toSorted();
  const current = Object.fromEntries(await Promise.all(names.map(readExportFile)));
  const bodies = Object.entries(applyDemoStory(current)).map(([name, payload]) => [
    name,
    `${JSON.stringify(payload, null, 2)}\n`,
  ]);
  await Promise.all(
    bodies.map(([name, body]) => writeFile(path.join(OUT_DIR, name), body, "utf8")),
  );

  const avatarNames = (await readdir(AVATARS_DIR)).toSorted();
  const avatars = await Promise.all(
    avatarNames.map((name) => readFile(path.join(AVATARS_DIR, name))),
  );

  const zip = new AdmZip();
  for (const [name, body] of bodies) {
    zip.addFile(name, Buffer.from(body, "utf8"));
  }
  for (const [index, name] of avatarNames.entries()) {
    zip.addFile(`avatars/${name}`, avatars[index]);
  }
  zip.writeZip(ZIP_PATH);
}

await buildSampleZip();
console.log(`Wrote ${ZIP_PATH}`);
