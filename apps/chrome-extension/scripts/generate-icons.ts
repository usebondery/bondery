import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generateIcons } from "@bondery/branding/icon-generator";
import { runTask } from "@bondery/helpers/boot";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const icons = [
  { format: "png" as const, name: "icon16.png", outDir: "../public/icons", size: 16 },
  { format: "png" as const, name: "icon48.png", outDir: "../public/icons", size: 48 },
  { format: "png" as const, name: "icon128.png", outDir: "../public/icons", size: 128 },
];

const svgPath = join(__dirname, "../../../packages/branding/src/assets/icon.svg");

try {
  await runTask({ active: "Generating icons from SVG", done: "Generated icons from SVG" }, () =>
    generateIcons({ baseDir: __dirname, icons, svgPath }),
  );
} catch {
  // `runTask` has already printed the failure, so only the exit code is left to set.
  process.exitCode = 1;
}
