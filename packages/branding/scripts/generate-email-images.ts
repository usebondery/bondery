import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { BRAND_PRIMARY_COLOR, BRAND_PRIMARY_SHADES } from "../src/colors.js";

/**
 * Draws the images of our emails as PNG: the icons above the title, and the logo.
 *
 * Gmail and Outlook remove SVG from an email. The web app serves the files at `/email/<name>.png`.
 * Sent emails link to them, so never rename or remove one.
 */
const __dirname = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = join(__dirname, "../src/assets");
const ICONS_DIR = join(ASSETS_DIR, "email");
const OUT_DIR = join(__dirname, "../../../apps/webapp/public/email");

/** Emails show each image at half of its size, so it stays sharp on a phone. */
const DENSITY = 2;
const TILE_SIZE = 88;
const TILE_RADIUS = 26;
const DRAWING_SIZE = 58;
const LOGOTYPE_WIDTH = 160;

/** The purple glass tile of the login pages, with the drawing in the middle. */
function toTile(drawing: string): string {
  const inset = (TILE_SIZE - DRAWING_SIZE) / 2;
  const nested = drawing.replace(
    'width="96" height="96"',
    `x="${inset}" y="${inset}" width="${DRAWING_SIZE}" height="${DRAWING_SIZE}"`,
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE_SIZE}" height="${TILE_SIZE}" viewBox="0 0 ${TILE_SIZE} ${TILE_SIZE}" fill="none">
<defs>
<linearGradient id="tile" x1="0.300" y1="0" x2="0.700" y2="1"><stop stop-color="${BRAND_PRIMARY_COLOR}"/><stop offset="1" stop-color="${BRAND_PRIMARY_SHADES[7]}"/></linearGradient>
<linearGradient id="glass" x1="0" y1="0" x2="0.700" y2="1"><stop stop-color="#fff" stop-opacity="0.340"/><stop offset="1" stop-color="#fff" stop-opacity="0.040"/></linearGradient>
</defs>
<rect width="${TILE_SIZE}" height="${TILE_SIZE}" rx="${TILE_RADIUS}" fill="url(#tile)"/>
<rect width="${TILE_SIZE}" height="${TILE_SIZE}" rx="${TILE_RADIUS}" fill="url(#glass)"/>
<rect x="0.500" y="0.500" width="${TILE_SIZE - 1}" height="${TILE_SIZE - 1}" rx="${TILE_RADIUS - 0.5}" stroke="#fff" stroke-opacity="0.240"/>
${nested}
</svg>`;
}

function rasterize(svg: string, width: number) {
  // An SVG is 72 dpi at its own size. A higher density draws it larger, so nothing is scaled up.
  return sharp(Buffer.from(svg), { density: 72 * DENSITY * 2 }).resize({ width: width * DENSITY });
}

mkdirSync(OUT_DIR, { recursive: true });

const icons = readdirSync(ICONS_DIR).filter((file) => file.endsWith(".svg"));
const images = await Promise.all([
  ...icons.map(async (file) => ({
    data: await rasterize(toTile(readFileSync(join(ICONS_DIR, file), "utf8")), TILE_SIZE)
      .png({ compressionLevel: 9 })
      .toBuffer(),
    name: basename(file, ".svg"),
  })),
  // White behind the black letters, because an inbox can turn the page dark.
  rasterize(readFileSync(join(ASSETS_DIR, "logotype-black.svg"), "utf8"), LOGOTYPE_WIDTH)
    .flatten({ background: "#ffffff" })
    .png({ compressionLevel: 9 })
    .toBuffer()
    .then((data) => ({ data, name: "logotype" })),
]);

for (const { data, name } of images) {
  writeFileSync(join(OUT_DIR, `${name}.png`), data);
}
process.stdout.write(`✓ Wrote ${images.length} email images\n`);
