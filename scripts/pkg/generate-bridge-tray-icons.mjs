/**
 * Rasterize the Bondery mark and paint a status badge in the top-right corner.
 *
 * The tray always uses the colour logo from `@bondery/branding`. This script
 * does not draw a second mark. Run it after a logo or badge change, then keep
 * the PNGs. `pnpm run check:bridge-tray-icons` fails when those files drift.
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

const LOGO_SVG = join(repoRoot, "packages/branding/src/assets/icon.svg");

const FILL = {
  attention: [217, 119, 6],
  paused: [107, 114, 128],
  signed_out: [107, 114, 128],
  stopped: [220, 38, 38],
  syncing: [37, 99, 235],
  waiting: [107, 114, 128],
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
 * @param {number} size
 * @returns {number}
 */
function ringWidth(size) {
  return size <= 16 ? 1 : 2;
}

/**
 * @param {Uint8ClampedArray} pixels
 * @param {number} size
 * @param {number} x
 * @param {number} y
 * @param {number[]} rgb
 * @param {number} alpha
 */
function blend(pixels, size, x, y, rgb, alpha) {
  if (x < 0 || y < 0 || x >= size || y >= size || alpha <= 0) {
    return;
  }
  const i = (y * size + x) * 4;
  const srcA = Math.min(1, alpha);
  const dstA = pixels[i + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) {
    return;
  }
  pixels[i] = Math.round((rgb[0] * srcA + pixels[i] * dstA * (1 - srcA)) / outA);
  pixels[i + 1] = Math.round((rgb[1] * srcA + pixels[i + 1] * dstA * (1 - srcA)) / outA);
  pixels[i + 2] = Math.round((rgb[2] * srcA + pixels[i + 2] * dstA * (1 - srcA)) / outA);
  pixels[i + 3] = Math.round(outA * 255);
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @returns {number}
 */
function circleCover(x, y, cx, cy, radius) {
  const dx = x + 0.5 - cx;
  const dy = y + 0.5 - cy;
  return Math.max(0, Math.min(1, radius + 0.5 - Math.hypot(dx, dy)));
}

/**
 * @param {Uint8ClampedArray} pixels
 * @param {number} size
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {number[]} rgb
 */
function fillCircle(pixels, size, cx, cy, radius, rgb) {
  const minX = Math.max(0, Math.floor(cx - radius - 1));
  const maxX = Math.min(size - 1, Math.ceil(cx + radius + 1));
  const minY = Math.max(0, Math.floor(cy - radius - 1));
  const maxY = Math.min(size - 1, Math.ceil(cy + radius + 1));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      blend(pixels, size, x, y, rgb, circleCover(x, y, cx, cy, radius));
    }
  }
}

/**
 * @param {Uint8ClampedArray} pixels
 * @param {number} size
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {number} thickness
 * @param {number[]} rgb
 */
function fillRect(pixels, size, x0, y0, x1, y1, rgb) {
  const minX = Math.max(0, Math.floor(x0));
  const maxX = Math.min(size - 1, Math.ceil(x1));
  const minY = Math.max(0, Math.floor(y0));
  const maxY = Math.min(size - 1, Math.ceil(y1));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const coverX = Math.max(0, Math.min(x + 1, x1) - Math.max(x, x0));
      const coverY = Math.max(0, Math.min(y + 1, y1) - Math.max(y, y0));
      blend(pixels, size, x, y, rgb, coverX * coverY);
    }
  }
}

/**
 * @param {Uint8ClampedArray} pixels
 * @param {number} size
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {number} thickness
 * @param {number[]} rgb
 */
function strokeLine(pixels, size, x0, y0, x1, y1, thickness, rgb) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = Math.hypot(dx, dy) || 1;
  const steps = Math.ceil(length * 2);
  const radius = thickness / 2;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    fillCircle(pixels, size, x0 + dx * t, y0 + dy * t, radius, rgb);
  }
}

/**
 * @param {Uint8ClampedArray} pixels
 * @param {number} size
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {number} start
 * @param {number} end
 * @param {number} thickness
 * @param {number[]} rgb
 */
function strokeArc(pixels, size, cx, cy, radius, start, end, thickness, rgb) {
  const sweep = end - start;
  const steps = Math.max(8, Math.ceil(Math.abs(sweep) * radius * 2));
  for (let i = 0; i <= steps; i += 1) {
    const angle = start + (sweep * i) / steps;
    fillCircle(
      pixels,
      size,
      cx + Math.cos(angle) * radius,
      cy + Math.sin(angle) * radius,
      thickness / 2,
      rgb,
    );
  }
}

/**
 * @param {Uint8ClampedArray} pixels
 * @param {number} size
 * @param {string} badge
 * @param {number} cx
 * @param {number} cy
 * @param {number} inner
 */
function drawGlyph(pixels, size, badge, cx, cy, inner) {
  const white = [255, 255, 255];
  const unit = inner / 8;
  if (badge === "paused") {
    const barW = Math.max(1.2, unit * 1.4);
    const barH = inner * 0.7;
    fillRect(
      pixels,
      size,
      cx - unit * 1.8,
      cy - barH / 2,
      cx - unit * 1.8 + barW,
      cy + barH / 2,
      white,
    );
    fillRect(
      pixels,
      size,
      cx + unit * 0.4,
      cy - barH / 2,
      cx + unit * 0.4 + barW,
      cy + barH / 2,
      white,
    );
    return;
  }
  if (badge === "waiting") {
    strokeArc(pixels, size, cx, cy, inner * 0.42, 0, Math.PI * 2, Math.max(1, unit * 0.7), white);
    strokeLine(pixels, size, cx, cy, cx, cy - inner * 0.28, Math.max(1, unit * 0.7), white);
    strokeLine(
      pixels,
      size,
      cx,
      cy,
      cx + inner * 0.22,
      cy + inner * 0.08,
      Math.max(1, unit * 0.7),
      white,
    );
    return;
  }
  if (badge === "attention") {
    fillRect(
      pixels,
      size,
      cx - unit * 0.55,
      cy - inner * 0.38,
      cx + unit * 0.55,
      cy + inner * 0.12,
      white,
    );
    fillCircle(pixels, size, cx, cy + inner * 0.32, Math.max(0.8, unit * 0.55), white);
    return;
  }
  if (badge === "stopped") {
    const arm = inner * 0.32;
    const thick = Math.max(1.1, unit * 0.9);
    strokeLine(pixels, size, cx - arm, cy - arm, cx + arm, cy + arm, thick, white);
    strokeLine(pixels, size, cx + arm, cy - arm, cx - arm, cy + arm, thick, white);
    return;
  }
  if (badge === "signed_out") {
    fillCircle(pixels, size, cx, cy, inner * 0.28, white);
    return;
  }
  if (badge === "syncing") {
    const radius = inner * 0.42;
    const thick = Math.max(1.2, unit * 0.85);
    strokeArc(pixels, size, cx, cy, radius, -Math.PI * 0.35, Math.PI * 0.7, thick, white);
    strokeArc(pixels, size, cx, cy, radius, Math.PI * 0.65, Math.PI * 1.7, thick, white);
    drawArrowHead(pixels, size, cx, cy, radius, Math.PI * 0.7, 1, white, unit);
    drawArrowHead(pixels, size, cx, cy, radius, Math.PI * 1.7, 1, white, unit);
  }
}

/**
 * @param {Uint8ClampedArray} pixels
 * @param {number} size
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {number} angle
 * @param {number[]} rgb
 * @param {number} unit
 */
function drawArrowHead(pixels, size, cx, cy, radius, angle, direction, rgb, unit) {
  const tipX = cx + Math.cos(angle) * (radius + unit * 0.15);
  const tipY = cy + Math.sin(angle) * (radius + unit * 0.15);
  const tangent = angle + (direction * Math.PI) / 2;
  const back = Math.max(1.6, unit * 1.6);
  const wing = Math.max(1.3, unit * 1.2);
  const baseX = tipX - Math.cos(tangent) * back;
  const baseY = tipY - Math.sin(tangent) * back;
  strokeLine(
    pixels,
    size,
    tipX,
    tipY,
    baseX + Math.cos(angle) * wing,
    baseY + Math.sin(angle) * wing,
    Math.max(1, unit * 0.8),
    rgb,
  );
  strokeLine(
    pixels,
    size,
    tipX,
    tipY,
    baseX - Math.cos(angle) * wing,
    baseY - Math.sin(angle) * wing,
    Math.max(1, unit * 0.8),
    rgb,
  );
}

/**
 * Paint the badge on a raster of the colour logo.
 *
 * @param {Uint8ClampedArray} pixels
 * @param {number} size
 * @param {string} badge
 */
function paintBadge(pixels, size, badge) {
  if (badge === "none") {
    return;
  }
  const diameter = size * 0.45;
  const ring = ringWidth(size);
  const cx = size - diameter / 2;
  const cy = diameter / 2;
  fillCircle(pixels, size, cx, cy, diameter / 2, [255, 255, 255]);
  fillCircle(pixels, size, cx, cy, diameter / 2 - ring, FILL[badge]);
  drawGlyph(pixels, size, badge, cx, cy, diameter / 2 - ring);
}

/**
 * @param {number} size
 * @returns {Promise<Uint8ClampedArray>}
 */
async function rasterLogo(size) {
  const { data, info } = await sharp(LOGO_SVG)
    .resize(size, size)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.width !== size || info.height !== size) {
    throw new Error(`logo raster is ${info.width}x${info.height}, expected ${size}x${size}`);
  }
  return new Uint8ClampedArray(data);
}

/**
 * Build every tray PNG as a path → bytes map. Does not write files.
 *
 * @returns {Promise<Map<string, Buffer>>}
 */
async function renderTrayIcons() {
  /** @type {Map<string, Buffer>} */
  const files = new Map();
  for (const size of TRAY_SIZES) {
    const logo = await rasterLogo(size);
    for (const badge of TRAY_BADGES) {
      const pixels = new Uint8ClampedArray(logo);
      paintBadge(pixels, size, badge);
      const png = await sharp(Buffer.from(pixels), {
        raw: { channels: 4, height: size, width: size },
      })
        .png({ adaptiveFiltering: false, compressionLevel: 9, palette: false })
        .toBuffer();
      files.set(trayIconPath(badge, size), png);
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
  console.log(`wrote ${files.size} tray PNG(s) to ${TRAY_ICON_DIR}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

export { paintBadge, renderTrayIcons, TRAY_BADGES, TRAY_ICON_DIR, TRAY_SIZES, trayIconPath };
