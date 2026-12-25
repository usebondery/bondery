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
/** An overlay is only the disc, so its glyph is larger than the one on the logo. */
const OVERLAY_GLYPH_SCALE = 1.4;
const UI_SIZE = 128;
const UI_ICON_DIR = "apps/bridge/src/assets/tray";

const ICON_DIRS = [TRAY_ICON_DIR, OVERLAY_ICON_DIR, UI_ICON_DIR];

/**
 * Thin bars blur when they fall between pixels, so the 16px overlay places them
 * on whole pixels.
 */
const OVERLAY_PIXEL_BARS = {
  attention: [
    { x0: 7, x1: 9, y0: 4, y1: 9 },
    { x0: 7, x1: 9, y0: 10, y1: 12 },
  ],
  paused: [
    { x0: 5, x1: 7, y0: 4, y1: 12 },
    { x0: 9, x1: 11, y0: 4, y1: 12 },
  ],
};

const LOGO_SVG = join(repoRoot, "packages/branding/src/assets/icon.svg");

const BADGE_FILL = {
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
  if (size <= 16) {
    return 1;
  }
  return size <= 64 ? 2 : size / 32;
}

/**
 * @typedef {{ pixels: Uint8ClampedArray, size: number }} TrayCanvas
 */

/**
 * @param {TrayCanvas} canvas
 * @param {number} x
 * @param {number} y
 * @param {number[]} rgb
 * @param {number} alpha
 */
function blend(canvas, x, y, rgb, alpha) {
  const { pixels, size } = canvas;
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
 * @param {TrayCanvas} canvas
 * @param {{ cx: number, cy: number, radius: number, rgb: number[] }} circle
 */
function fillCircle(canvas, circle) {
  const { size } = canvas;
  const { cx, cy, radius, rgb } = circle;
  const minX = Math.max(0, Math.floor(cx - radius - 1));
  const maxX = Math.min(size - 1, Math.ceil(cx + radius + 1));
  const minY = Math.max(0, Math.floor(cy - radius - 1));
  const maxY = Math.min(size - 1, Math.ceil(cy + radius + 1));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      blend(canvas, x, y, rgb, circleCover(x, y, cx, cy, radius));
    }
  }
}

/**
 * @param {TrayCanvas} canvas
 * @param {{ x0: number, y0: number, x1: number, y1: number }} rect
 * @param {number[]} rgb
 */
function fillRect(canvas, rect, rgb) {
  const { size } = canvas;
  const { x0, y0, x1, y1 } = rect;
  const minX = Math.max(0, Math.floor(x0));
  const maxX = Math.min(size - 1, Math.ceil(x1));
  const minY = Math.max(0, Math.floor(y0));
  const maxY = Math.min(size - 1, Math.ceil(y1));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const coverX = Math.max(0, Math.min(x + 1, x1) - Math.max(x, x0));
      const coverY = Math.max(0, Math.min(y + 1, y1) - Math.max(y, y0));
      blend(canvas, x, y, rgb, coverX * coverY);
    }
  }
}

/**
 * @param {TrayCanvas} canvas
 * @param {{ x0: number, y0: number, x1: number, y1: number, thickness: number, rgb: number[] }} line
 */
function strokeLine(canvas, line) {
  const { x0, y0, x1, y1, thickness, rgb } = line;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = Math.hypot(dx, dy) || 1;
  const steps = Math.ceil(length * 2);
  const radius = thickness / 2;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    fillCircle(canvas, { cx: x0 + dx * t, cy: y0 + dy * t, radius, rgb });
  }
}

/**
 * @param {TrayCanvas} canvas
 * @param {{ cx: number, cy: number, radius: number, start: number, end: number, thickness: number, rgb: number[] }} arc
 */
function strokeArc(canvas, arc) {
  const { cx, cy, radius, start, end, thickness, rgb } = arc;
  const sweep = end - start;
  const steps = Math.max(8, Math.ceil(Math.abs(sweep) * radius * 2));
  for (let i = 0; i <= steps; i += 1) {
    const angle = start + (sweep * i) / steps;
    fillCircle(canvas, {
      cx: cx + Math.cos(angle) * radius,
      cy: cy + Math.sin(angle) * radius,
      radius: thickness / 2,
      rgb,
    });
  }
}

/**
 * @param {TrayCanvas} canvas
 * @param {{ badge: string, cx: number, cy: number, inner: number }} glyph
 */
function drawGlyph(canvas, glyph) {
  const { badge, cx, cy, inner } = glyph;
  const white = [255, 255, 255];
  const unit = inner / 8;
  if (badge === "paused") {
    const barW = Math.max(1.2, unit * 1.4);
    const barH = inner * 0.7;
    fillRect(
      canvas,
      {
        x0: cx - unit * 1.8,
        x1: cx - unit * 1.8 + barW,
        y0: cy - barH / 2,
        y1: cy + barH / 2,
      },
      white,
    );
    fillRect(
      canvas,
      {
        x0: cx + unit * 0.4,
        x1: cx + unit * 0.4 + barW,
        y0: cy - barH / 2,
        y1: cy + barH / 2,
      },
      white,
    );
    return;
  }
  if (badge === "waiting") {
    strokeArc(canvas, {
      cx,
      cy,
      end: Math.PI * 2,
      radius: inner * 0.42,
      rgb: white,
      start: 0,
      thickness: Math.max(1, unit * 0.7),
    });
    strokeLine(canvas, {
      rgb: white,
      thickness: Math.max(1, unit * 0.7),
      x0: cx,
      x1: cx,
      y0: cy,
      y1: cy - inner * 0.28,
    });
    strokeLine(canvas, {
      rgb: white,
      thickness: Math.max(1, unit * 0.7),
      x0: cx,
      x1: cx + inner * 0.22,
      y0: cy,
      y1: cy + inner * 0.08,
    });
    return;
  }
  if (badge === "attention") {
    fillRect(
      canvas,
      {
        x0: cx - unit * 0.55,
        x1: cx + unit * 0.55,
        y0: cy - inner * 0.38,
        y1: cy + inner * 0.12,
      },
      white,
    );
    fillCircle(canvas, {
      cx,
      cy: cy + inner * 0.32,
      radius: Math.max(0.8, unit * 0.55),
      rgb: white,
    });
    return;
  }
  if (badge === "stopped") {
    const arm = inner * 0.32;
    const thick = Math.max(1.1, unit * 0.9);
    strokeLine(canvas, {
      rgb: white,
      thickness: thick,
      x0: cx - arm,
      x1: cx + arm,
      y0: cy - arm,
      y1: cy + arm,
    });
    strokeLine(canvas, {
      rgb: white,
      thickness: thick,
      x0: cx + arm,
      x1: cx - arm,
      y0: cy - arm,
      y1: cy + arm,
    });
    return;
  }
  if (badge === "signed_out") {
    fillCircle(canvas, { cx, cy, radius: inner * 0.28, rgb: white });
    return;
  }
  if (badge === "syncing") {
    const radius = inner * 0.42;
    const thick = Math.max(1.2, unit * 0.85);
    strokeArc(canvas, {
      cx,
      cy,
      end: Math.PI * 0.7,
      radius,
      rgb: white,
      start: -Math.PI * 0.35,
      thickness: thick,
    });
    strokeArc(canvas, {
      cx,
      cy,
      end: Math.PI * 1.7,
      radius,
      rgb: white,
      start: Math.PI * 0.65,
      thickness: thick,
    });
    drawArrowHead(canvas, { angle: Math.PI * 0.7, cx, cy, direction: 1, radius, rgb: white, unit });
    drawArrowHead(canvas, { angle: Math.PI * 1.7, cx, cy, direction: 1, radius, rgb: white, unit });
  }
}

/**
 * @param {TrayCanvas} canvas
 * @param {{ cx: number, cy: number, radius: number, angle: number, direction: number, rgb: number[], unit: number }} arrow
 */
function drawArrowHead(canvas, arrow) {
  const { cx, cy, radius, angle, direction, rgb, unit } = arrow;
  const tipX = cx + Math.cos(angle) * (radius + unit * 0.15);
  const tipY = cy + Math.sin(angle) * (radius + unit * 0.15);
  const tangent = angle + (direction * Math.PI) / 2;
  const back = Math.max(1.6, unit * 1.6);
  const wing = Math.max(1.3, unit * 1.2);
  const baseX = tipX - Math.cos(tangent) * back;
  const baseY = tipY - Math.sin(tangent) * back;
  strokeLine(canvas, {
    rgb,
    thickness: Math.max(1, unit * 0.8),
    x0: tipX,
    x1: baseX + Math.cos(angle) * wing,
    y0: tipY,
    y1: baseY + Math.sin(angle) * wing,
  });
  strokeLine(canvas, {
    rgb,
    thickness: Math.max(1, unit * 0.8),
    x0: tipX,
    x1: baseX - Math.cos(angle) * wing,
    y0: tipY,
    y1: baseY - Math.sin(angle) * wing,
  });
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
  paintDisc(
    { pixels, size },
    { badge, cx: size - diameter / 2, cy: diameter / 2, diameter, glyphScale: 1 },
  );
}

/**
 * Paint the white ring, the badge colour and the glyph.
 *
 * @param {TrayCanvas} canvas
 * @param {{ badge: string, cx: number, cy: number, diameter: number, glyphScale: number }} disc
 */
function paintDisc(canvas, disc) {
  const { badge, cx, cy, diameter, glyphScale } = disc;
  const inner = diameter / 2 - ringWidth(canvas.size);
  fillCircle(canvas, { cx, cy, radius: diameter / 2, rgb: [255, 255, 255] });
  fillCircle(canvas, { cx, cy, radius: inner, rgb: BADGE_FILL[badge] });
  const bars = diameter === 16 ? OVERLAY_PIXEL_BARS[badge] : undefined;
  if (bars) {
    for (const bar of bars) {
      fillRect(canvas, bar, [255, 255, 255]);
    }
    return;
  }
  drawGlyph(canvas, { badge, cx, cy, inner: inner * glyphScale });
}

/**
 * @param {Uint8ClampedArray} pixels
 * @param {number} size
 * @returns {Promise<Buffer>}
 */
function encodePng(pixels, size) {
  return sharp(Buffer.from(pixels), { raw: { channels: 4, height: size, width: size } })
    .png({ adaptiveFiltering: false, compressionLevel: 9, palette: false })
    .toBuffer();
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
      const pixels = new Uint8ClampedArray(logo);
      paintBadge(pixels, size, badge);
      const path =
        size === UI_SIZE ? `${UI_ICON_DIR}/${badge}-${size}.png` : trayIconPath(badge, size);
      files.set(path, await encodePng(pixels, size));
    }
  }
  for (const size of OVERLAY_SIZES) {
    for (const badge of Object.keys(BADGE_FILL)) {
      const pixels = new Uint8ClampedArray(size * size * 4);
      const center = size / 2;
      paintDisc(
        { pixels, size },
        { badge, cx: center, cy: center, diameter: size, glyphScale: OVERLAY_GLYPH_SCALE },
      );
      files.set(`${OVERLAY_ICON_DIR}/${badge}-${size}.png`, await encodePng(pixels, size));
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
  paintBadge,
  renderTrayIcons,
  TRAY_BADGES,
  TRAY_ICON_DIR,
  TRAY_SIZES,
  trayIconPath,
  UI_ICON_DIR,
};
