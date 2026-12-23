import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generateIcons } from "@bondery/branding/icon-generator";
import { detachPromise } from "@bondery/helpers/async";
import { runTask } from "@bondery/helpers/boot";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const repoRoot = join(__dirname, "../../..");
const pluginConfigPath = join(repoRoot, "llm-plugins/src/plugin.config.json");
// The website image is a pruned tree and does not contain the plugin source.
const includePluginIcon = existsSync(pluginConfigPath);

const icons = [
  { format: "ico" as const, name: "favicon.ico", outDir: "../src/app", size: 48 },
  { format: "png" as const, name: "icon.png", outDir: "../src/app/icons", size: 512 },
  { format: "png" as const, name: "apple-icon.png", outDir: "../src/app/icons", size: 180 },
  { format: "svg" as const, name: "logo.svg", outDir: "../public" },
  { format: "bimi" as const, name: "bimi.svg", outDir: "../public" },
  ...(includePluginIcon
    ? [
        {
          format: "png" as const,
          name: "icon.png",
          outDir: "../../../llm-plugins/src/assets",
          size: 512,
        },
      ]
    : []),
];

const svgPath = join(__dirname, "../../../packages/branding/src/assets/icon.svg");

/** Copy the source icon into llm-plugins/claude and llm-plugins/openai. */
function buildLlmPlugins(): void {
  const build = spawnSync(process.execPath, [join(repoRoot, "scripts/pkg/build-llm-plugins.mjs")], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  if (build.error) {
    throw build.error;
  }
  if (build.status !== 0) {
    throw new Error(`${build.stderr}${build.stdout}`.trim() || `exit code ${build.status}`);
  }
}

async function main(): Promise<void> {
  await runTask({ active: "Generating icons from SVG", done: "Generated icons from SVG" }, () =>
    generateIcons({ baseDir: __dirname, icons, svgPath }),
  );

  if (!includePluginIcon) {
    return;
  }

  await runTask({ active: "Building LLM plugins", done: "Built LLM plugins" }, buildLlmPlugins);
}

// `runTask` has already printed the failure, so only the exit code is left to set.
detachPromise(main(), () => {
  process.exitCode = 1;
});
