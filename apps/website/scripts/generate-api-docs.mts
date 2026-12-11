import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runTask } from "@bondery/helpers/boot";
import { generateFiles } from "fumadocs-openapi";
import { openapi } from "../src/lib/openapi.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");

async function main() {
  // `generateFiles` prints one "Generated:" line per page. `runTask` holds those lines back
  // and shows one result line.
  await runTask(
    { active: "Generating API reference docs", done: "Generated API reference docs" },
    () =>
      generateFiles({
        addGeneratedComment: true,
        groupBy: "route",
        // Keep the operation description in frontmatter. `DocsPage` renders it as the
        // page description, the same way error pages do. In-body rendering duplicates it.
        includeDescription: false,
        input: openapi,
        meta: true,
        output: join(repoRoot, "docs/api/api-reference/_generated"),
        per: "operation",
      }),
  );
}

// `runTask` has already printed the failure, so only the exit code is left to set.
main().catch(() => {
  process.exitCode = 1;
});
