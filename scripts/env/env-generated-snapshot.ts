/**
 * Snapshot of the files the env codegen writes, for `pnpm run env:check`.
 *
 * The check compares the codegen output with this snapshot, not with the git index. A hand edit
 * that the codegen keeps (a turbo.json `dependsOn`, for example) is then not reported as stale
 * just because it is not staged yet. In CI the tree is clean, so both comparisons agree.
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Files the codegen writes, as git pathspecs. */
const GENERATED_PATHSPECS =
  ".env.local.example turbo.json 'apps/**/.env*.example' 'apps/**/.env.example' deploy/bondery/.env.example deploy/ops/.env.example";

/** Repo-relative path to file content for every tracked generated file. */
export type GeneratedSnapshot = Map<string, string>;

/** Reads every tracked generated file. Call it before the codegen runs. */
export function snapshotGenerated(repoRoot: string): GeneratedSnapshot {
  const files = execSync(`git ls-files -- ${GENERATED_PATHSPECS}`, {
    cwd: repoRoot,
    encoding: "utf-8",
  })
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  return new Map(files.map((file) => [file, readFileSync(join(repoRoot, file), "utf-8")]));
}

/** The repo-relative paths whose content the codegen changed since `before`. */
export function changedSinceSnapshot(repoRoot: string, before: GeneratedSnapshot): string[] {
  return [...before]
    .filter(([file, content]) => readFileSync(join(repoRoot, file), "utf-8") !== content)
    .map(([file]) => file);
}
