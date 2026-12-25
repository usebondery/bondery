/**
 * Rasterize the Bondery mark and paint a status badge in the top-right corner.
 *
 * The tray always uses the colour logo from `@bondery/branding`. This script
 * does not draw a second mark. It also writes the badge alone for the Windows
 * taskbar overlay, and large tray images for the app's own pages. Run it after
 * a logo or badge change, then keep the PNGs. `pnpm run check:bridge-tray-icons` fails when those files drift.
 *
 * Usage: node scripts/pkg/generate-bridge-tray-icons.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = join(fileURLToPath(new URL(".", import.meta.url)), "../..");
const requireFromBranding = createRequire(join(repoRoot, "packages/branding/package.json"));
const sharp = requireFromBranding("sharp");

const TRAY_BADGES = ["none", "syncing", "paused", "waiting", "attention", "stopped", "signed_out"];
const TRAY_SIZES = [16, 32, 64];
const TRAY_ICON_DIR = "apps/bridge/src-tauri/icons/tray";

const OVERLAY_SIZES = [16, 24, 32];
const OVERLAY_ICON_DIR = "apps/bridge/src-tauri/icons/overlay";
const UI_SIZE = 128;
const UI_ICON_DIR = "apps/bridge/src/assets/tray";

const ICON_DIRS = [TRAY_ICON_DIR, OVERLAY_ICON_DIR, UI_ICON_DIR];

const LOGO_SVG = join(repoRoot, "packages/branding/src/assets/icon.svg");

const BADGE_FILL = {
  attention: "#d97706",
  paused: "#6b7280",
  signed_out: "#6b7280",
  stopped: "#dc2626",
  syncing: "#2563eb",
  waiting: "#6b7280",
};

/** The ring keeps the badge apart from the logo and from the taskbar. */
const RING_FILL = "#0b0b0d";

/** The badge covers half of the logo, so at 32px it is exactly one 16-unit grid. */
const BADGE_SHARE = 0.5;

/** Below this size a glyph is only a few grey pixels, so the badge is its colour alone. */
const MIN_GLYPH_DIAMETER = 12;

/**
 * The white glyphs, on a grid of 16 units with the disc centre at 8,8. Straight edges lie on
 * whole units, so they stay sharp at 16px. In `waiting` the disc itself is the clock face.
 */
const BADGE_GLYPHS = {
  attention: '<rect x="7" y="4" width="2" height="5"/><rect x="7" y="10" width="2" height="2"/>',
  paused: '<rect x="5" y="5" width="2" height="6"/><rect x="9" y="5" width="2" height="6"/>',
  signed_out:
    '<circle cx="8" cy="6.1" r="2"/><path d="M4.4 11.9a3.6 3.1 0 0 1 7.2 0z" stroke-linejoin="round"/>',
  stopped:
    '<path d="M5.75 5.75l4.5 4.5m0-4.5l-4.5 4.5" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>',
  syncing:
    '<path d="M11.25 8.5a3.25 3.25 0 1 1-1.1-2.95" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/><path d="M11.9 3.4v3.6H8.3z"/>',
  waiting:
    '<path d="M8 4.5V8l2.4 1.6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
};

/**
 * Relative path of one generated PNG.
 *
 * @param {string} badge
 * @param {number} size
 * @returns {string}
 */
function trayIconPath(badge, size) {
  return `${TRAY_ICON_DIR}/${badge}-${size}.png`;
}

/**
 * One badge as SVG: the black ring, the badge colour and the white glyph.
 *
 * @param {string} badge
 * @param {number} diameter Size of the image in pixels.
 * @returns {Buffer}
 */
function badgeSvg(badge, diameter) {
  const glyph = diameter < MIN_GLYPH_DIAMETER ? "" : BADGE_GLYPHS[badge];
  // The ring is one unit, and never thinner than one pixel.
  const ring = Math.max(1, 16 / diameter);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${diameter}" height="${diameter}" viewBox="0 0 16 16">` +
      `<circle cx="8" cy="8" r="8" fill="${RING_FILL}"/>` +
      `<circle cx="8" cy="8" r="${8 - ring}" fill="${BADGE_FILL[badge]}"/>` +
      `<g fill="#fff">${glyph}</g></svg>`,
  );
}

/**
 * The logo with the badge in its top-right corner.
 *
 * @param {Buffer} logo
 * @param {number} size
 * @param {string} badge
 * @returns {Promise<Buffer>}
 */
function trayPng(logo, size, badge) {
  const image = sharp(logo);
  if (badge !== "none") {
    const diameter = size * BADGE_SHARE;
    image.composite([{ input: badgeSvg(badge, diameter), left: size - diameter, top: 0 }]);
  }
  return encodePng(image);
}

/**
 * @param {import("sharp").Sharp} image
 * @returns {Promise<Buffer>}
 */
function encodePng(image) {
  return image.png({ adaptiveFiltering: false, compressionLevel: 9, palette: false }).toBuffer();
}

/**
 * @param {number} size
 * @returns {Promise<Buffer>}
 */
function rasterLogo(size) {
  return sharp(LOGO_SVG).resize(size, size).ensureAlpha().png().toBuffer();
}

/**
 * Build every tray, overlay and page PNG as a path → bytes map. Does not write files.
 *
 * @returns {Promise<Map<string, Buffer>>}
 */
async function renderTrayIcons() {
  /** @type {Map<string, Buffer>} */
  const files = new Map();
  for (const size of [...TRAY_SIZES, UI_SIZE]) {
    const logo = await rasterLogo(size);
    for (const badge of TRAY_BADGES) {
      const path =
        size === UI_SIZE ? `${UI_ICON_DIR}/${badge}-${size}.png` : trayIconPath(badge, size);
      files.set(path, await trayPng(logo, size, badge));
    }
  }
  // An overlay is the badge alone.
  for (const size of OVERLAY_SIZES) {
    for (const badge of Object.keys(BADGE_FILL)) {
      const image = sharp(badgeSvg(badge, size));
      files.set(`${OVERLAY_ICON_DIR}/${badge}-${size}.png`, await encodePng(image));
    }
  }
  return files;
}

async function main() {
  const files = await renderTrayIcons();
  for (const [relative, bytes] of files) {
    const path = join(repoRoot, relative);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
  }
  console.log(`wrote ${files.size} PNG(s) to ${ICON_DIRS.join(", ")}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

export {
  BADGE_FILL,
  ICON_DIRS,
  OVERLAY_ICON_DIR,
  OVERLAY_SIZES,
  renderTrayIcons,
  TRAY_BADGES,
  TRAY_ICON_DIR,
  TRAY_SIZES,
  trayIconPath,
  UI_ICON_DIR,
};
