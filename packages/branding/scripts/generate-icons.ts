import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { toBimiSvg } from "./bimi-svg.js";

function writeFileIfChanged(filePath: string, contents: Buffer): boolean {
  if (existsSync(filePath) && readFileSync(filePath).equals(contents)) {
    return false;
  }
  writeFileSync(filePath, contents);
  return true;
}

async function rasterizeIcon(svg: Buffer, size: number, fileName: string): Promise<Buffer> {
  const tempDir = mkdtempSync(join(tmpdir(), "bondery-icon-"));
  try {
    const tempFile = join(tempDir, fileName);
    await sharp(svg).resize(size, size).toFile(tempFile);
    return readFileSync(tempFile);
  } finally {
    rmSync(tempDir, { force: true, recursive: true });
  }
}
export interface IconConfig {
  /** `bimi` is the SVG that the BIMI DNS record points to. See `toBimiSvg`. */
  format: "png" | "ico" | "svg" | "bimi";
  /** Fill the corners, for a phone that cuts the icon to its own shape. Only for `png`. */
  isSquare?: boolean;
  name: string;
  outDir: string;
  size?: number;
}

export interface GenerateIconsOptions {
  baseDir: string;
  icons: IconConfig[];
  svgPath: string;
}

export interface GenerateIconsResult {
  /** Icons that were already up to date. */
  unchanged: number;
  /** Icons whose bytes changed and were written. */
  written: number;
}

/**
 * Generates icons from an SVG source file.
 * Skips the write when the destination already has the same bytes, so Next/Turbo
 * watchers do not treat a no-op regenerate as a source change.
 *
 * Prints nothing and throws on failure: the caller owns the progress line (see `runTask` in
 * `@bondery/helpers/boot`) and the exit code.
 */
export async function generateIcons(options: GenerateIconsOptions): Promise<GenerateIconsResult> {
  const { svgPath, icons, baseDir } = options;
  const result: GenerateIconsResult = { unchanged: 0, written: 0 };

  if (!existsSync(svgPath)) {
    throw new Error(`SVG icon not found at ${svgPath}`);
  }

  for (const icon of icons) {
    const outputPath = join(baseDir, icon.outDir, icon.name);
    const outputDir = dirname(outputPath);

    if (!existsSync(outputDir)) {
      mkdirSync(outputDir, { recursive: true });
    }

    let nextBytes: Buffer;
    if (icon.format === "svg") {
      nextBytes = readFileSync(svgPath);
    } else if (icon.format === "bimi") {
      nextBytes = Buffer.from(toBimiSvg(readFileSync(svgPath, "utf8")));
    } else {
      const { size } = icon;
      if (!size) {
        throw new Error(`Size is required for ${icon.format} format`);
      }
      const svg = icon.isSquare
        ? Buffer.from(toBimiSvg(readFileSync(svgPath, "utf8")))
        : readFileSync(svgPath);
      nextBytes = await rasterizeIcon(svg, size, icon.name);
    }

    if (writeFileIfChanged(outputPath, nextBytes)) {
      result.written += 1;
    } else {
      result.unchanged += 1;
    }
  }

  return result;
}
