/**
 * Protect the images of emails that people already have.
 *
 * A sent email does not hold its images. It links to `/images/email/<name>.png` in the web app, for
 * years. So a renamed or deleted file breaks old emails, and a changed file changes them.
 *
 * `packages/branding/email-images.json` lists each image with the SHA-256 of its bytes. Only
 * `generate:email-images` writes it. A file that differs from the list fails, and so does an entry
 * that the base branch has and this branch lacks.
 *
 * Usage:
 *   node scripts/check/check-email-images.mjs                     # against origin/main
 *   node scripts/check/check-email-images.mjs --base origin/main
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { createCheck } from "./check-report.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "../..");
const IMAGES_DIR = "apps/webapp/public/images/email";
const LIST_PATH = "packages/branding/email-images.json";
const GENERATE = "pnpm --filter @bondery/branding run generate:email-images";
const RULES =
  "Read `Change an image that emails link to` in .agents/skills/bondery-emails/references/templates-and-branding.md.";

/**
 * @param {{ base: Record<string, string>, files: Record<string, string>, list: Record<string, string> }} input
 *   SHA-256 by file name: the list on the base branch, the files on disk, and the list on this branch
 * @returns {string[]} one message per problem
 */
function emailImageFailures({ base, files, list }) {
  const failures = [];
  for (const name of Object.keys(base)) {
    if (!(name in list)) {
      failures.push(`${name} left ${LIST_PATH}. Sent emails link to it. Restore it. ${RULES}`);
    }
  }
  for (const [name, hash] of Object.entries(list)) {
    if (!(name in files)) {
      failures.push(
        `${IMAGES_DIR}/${name} is missing. Sent emails link to it. Restore it. ${RULES}`,
      );
    } else if (files[name] !== hash) {
      failures.push(
        `${IMAGES_DIR}/${name} changed, and this also changes emails that people already have. Restore it, or run \`${GENERATE} --replace ${name}\` if that is what you want. ${RULES}`,
      );
    }
  }
  for (const name of Object.keys(files)) {
    if (!(name in list)) {
      failures.push(`${IMAGES_DIR}/${name} is not in ${LIST_PATH}. Run \`${GENERATE}\` to add it.`);
    }
  }
  return failures;
}

function git(args) {
  return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" });
}

/** The text of the list on the base branch. An empty list when that branch has no file yet. */
function readBaseList(ref) {
  const commit = git(["merge-base", "HEAD", ref]).trim();
  const isListed = git(["ls-tree", "--name-only", commit, "--", LIST_PATH]).trim() !== "";
  return isListed ? git(["show", `${commit}:${LIST_PATH}`]) : "{}";
}

function readImages() {
  const names = readdirSync(join(ROOT, IMAGES_DIR), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
  const prefix = join(ROOT, IMAGES_DIR).length + 1;
  return Object.fromEntries(
    names.map((path) => [
      path.slice(prefix).replaceAll("\\", "/"),
      createHash("sha256").update(readFileSync(path)).digest("hex"),
    ]),
  );
}

function main() {
  const index = process.argv.indexOf("--base");
  const ref = index === -1 ? "origin/main" : process.argv[index + 1];
  const list = JSON.parse(readFileSync(join(ROOT, LIST_PATH), "utf8"));
  const check = createCheck("check-email-images");
  for (const failure of emailImageFailures({
    base: JSON.parse(readBaseList(ref)),
    files: readImages(),
    list,
  })) {
    check.add(failure);
  }
  check.ok(`${Object.keys(list).length} images`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

export { emailImageFailures };
