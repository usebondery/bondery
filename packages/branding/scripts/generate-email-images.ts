import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { BRAND_PRIMARY_COLOR, BRAND_PRIMARY_SHADES } from "../src/colors.js";

/**
 * Draws the images of our emails as PNG: the icons above the title, and the logo.
 *
 * Gmail and Outlook remove SVG from an email. The web app serves the files at
 * `/images/email/<name>.png`. Sent emails link to them, so never rename or remove one.
 *
 * The script draws only the images that do not exist yet. `--replace <name>.png` draws one again,
 * and that also changes the emails that people already have. Each written file goes into
 * `email-images.json`, which `pnpm run check:email-images` compares with the files.
 */
const __dirname = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = join(__dirname, "../src/assets");
const ICONS_DIR = join(ASSETS_DIR, "email");
const OUT_DIR = join(__dirname, "../../../apps/webapp/public/images/email");
const LIST_PATH = join(__dirname, "../email-images.json");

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

const { values } = parseArgs({ options: { replace: { multiple: true, type: "string" } } });
const replaced = new Set(values.replace);

mkdirSync(OUT_DIR, { recursive: true });

const icons = readdirSync(ICONS_DIR).filter((file) => file.endsWith(".svg"));
const images = await Promise.all([
  ...icons.map(async (file) => ({
    data: await rasterize(toTile(readFileSync(join(ICONS_DIR, file), "utf8")), TILE_SIZE)
      .png({ compressionLevel: 9 })
      .toBuffer(),
    name: `${basename(file, ".svg")}.png`,
  })),
  // White behind the black letters, because an inbox can turn the page dark.
  rasterize(readFileSync(join(ASSETS_DIR, "logotype-black.svg"), "utf8"), LOGOTYPE_WIDTH)
    .flatten({ background: "#ffffff" })
    .png({ compressionLevel: 9 })
    .toBuffer()
    .then((data) => ({ data, name: "logotype.png" })),
]);

const unknown = [...replaced].filter((name) => images.every((image) => image.name !== name));
if (unknown.length > 0) {
  throw new Error(
    `No drawing for ${unknown.join(", ")}. Pass the file name, for example --replace welcome.png.`,
  );
}

const written = images.filter(({ name }) => replaced.has(name) || !existsSync(join(OUT_DIR, name)));
const list: Record<string, string> = JSON.parse(readFileSync(LIST_PATH, "utf8"));
for (const { data, name } of written) {
  writeFileSync(join(OUT_DIR, name), data);
  list[name] = createHash("sha256").update(data).digest("hex");
}
const sorted = Object.fromEntries(
  Object.entries(list).sort(([a], [b]) => a.localeCompare(b, "en")),
);
writeFileSync(LIST_PATH, `${JSON.stringify(sorted, null, 2)}\n`);
process.stdout.write(
  `✓ Wrote ${written.length} of ${images.length} email images. The others exist already.\n`,
);
