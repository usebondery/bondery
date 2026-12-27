/**
 * Load the API development env file, then fill any gap from the boot profile.
 *
 * The dev server starts with `--env-file` pointed at the api target's dev file
 * (`SYNC_TARGETS`). Tests use that same file so TLS and Redis settings are present.
 * A variable already set in the process keeps its value.
 * `NODE_ENV` stays `test` so the pino-pretty worker does not keep the event loop alive.
 */

import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { applyApiBootEnv, SYNC_TARGETS } from "@bondery/helpers/env";

const WORKSPACE_FILE = "pnpm-workspace.yaml";

function repoRoot(start: string): string {
  let current = start;
  for (;;) {
    if (existsSync(resolve(current, WORKSPACE_FILE))) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) {
      throw new Error(`Cannot find ${WORKSPACE_FILE} above ${start}`);
    }
    current = parent;
  }
}

function loadApiDevEnv(): void {
  const api = SYNC_TARGETS.find((target) => target.id === "api");
  if (!api) {
    return;
  }
  const file = resolve(repoRoot(dirname(fileURLToPath(import.meta.url))), api.devFile);
  if (!existsSync(file)) {
    return;
  }
  process.loadEnvFile(file);
}

export function loadTestEnv(): void {
  loadApiDevEnv();
  applyApiBootEnv();
  process.env["NODE_ENV"] = "test";
}
