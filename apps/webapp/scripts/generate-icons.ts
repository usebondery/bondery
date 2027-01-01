import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generateIcons } from "@bondery/branding/icon-generator";
import { runTask } from "@bondery/helpers/boot";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const icons = [
  {
    format: "ico" as const,
    name: "favicon.ico",
    outDir: "../src/app",
    size: 48,
  },
  {
    format: "png" as const,
    name: "icon.png",
    outDir: "../src/app/icons",
    size: 512,
  },
  {
    format: "png" as const,
    isSquare: true,
    name: "apple-icon.png",
    // Next.js links an icon file only from the folder of a layout or a page.
    outDir: "../src/app",
    size: 180,
  },
  { format: "svg" as const, name: "logo.svg", outDir: "../public" },
  {
    format: "png" as const,
    name: "pwa-192.png",
    outDir: "../public/icons",
    size: 192,
  },
  {
    format: "png" as const,
    name: "pwa-512.png",
    outDir: "../public/icons",
    size: 512,
  },
  {
    format: "png" as const,
    isSquare: true,
    name: "pwa-maskable-512.png",
    outDir: "../public/icons",
    size: 512,
  },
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
