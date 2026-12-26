import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as cheerio from "cheerio";
import sharp from "sharp";
import { renderSvg } from "takumi-js";

/**
 * Draws the images of the root `README.md`: the buttons, and the app on a laptop.
 *
 * GitHub shows an SVG in a README as an image, and an image cannot load a web font. So Takumi
 * converts the Lexend text to outlines, and the button looks the same on every machine.
 *
 * The icons are Tabler outline icons (MIT), the set that the product uses.
 */
const __dirname = dirname(fileURLToPath(import.meta.url));
const FONT_FILE = join(__dirname, "../src/assets/fonts/Lexend.woff2");
const OUT_DIR = join(__dirname, "../../../.github/assets");

const BRANDS_DIR = join(__dirname, "../src/assets/brands");
const SCREENSHOT_FILE = join(
  __dirname,
  "../../../apps/website/public/images/hero-app-dashboard.png",
);

const HEIGHT = 56;
const LOGO_BUTTON_HEIGHT = 40;

interface ReadmeButton {
  /** Tabler outline paths on a 24 px grid. */
  icon: readonly string[];
  name: string;
  /** Small first line. */
  overline: string;
  title: string;
  width: number;
}

const BUTTONS: readonly ReadmeButton[] = [
  {
    icon: [
      "M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0",
      "M3.6 9h16.8",
      "M3.6 15h16.8",
      "M11.5 3a17 17 0 0 0 0 18",
      "M12.5 3a17 17 0 0 1 0 18",
    ],
    name: "sign-in-web",
    overline: "Sign in on the",
    title: "Web",
    width: 172,
  },
  {
    icon: [
      "M13.5 16h-9.5a1 1 0 0 1 -1 -1v-10a1 1 0 0 1 1 -1h16a1 1 0 0 1 1 1v7.5",
      "M7 20h5",
      "M9 16v4",
      "M19 16v6",
      "M22 19l-3 3l-3 -3",
    ],
    name: "download-desktop",
    overline: "Download for",
    title: "Desktop",
    width: 172,
  },
  {
    icon: [
      "M3 7a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v2a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3v-2",
      "M3 15a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v2a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3l0 -2",
      "M7 8l0 .01",
      "M7 16l0 .01",
      "M11 8h6",
      "M11 16h6",
    ],
    name: "self-host",
    overline: "On your server",
    title: "Self-host",
    width: 172,
  },
];

function buttonHtml({ icon, overline, title }: ReadmeButton): string {
  const paths = icon.map((d) => `<path d="${d}" />`).join("");
  const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

  return `<div style="display:flex;align-items:center;width:100%;height:100%;padding:0 16px;background:#000000;border:1px solid #a6a6a6;border-radius:8px;color:#ffffff;font-family:Lexend">
    ${iconSvg}
    <div style="display:flex;flex-direction:column;margin-left:12px">
      <div style="font-size:11px;line-height:14px;font-weight:400">${overline}</div>
      <div style="font-size:20px;line-height:23px;font-weight:600">${title}</div>
    </div>
  </div>`;
}

/** One-line button with a logo: AI agents and community links. */
interface LogoButton {
  color: string;
  label: string;
  /** Inner markup of the logo and its `viewBox`. */
  logo: { markup: string; viewBox: string };
  name: string;
  width: number;
}

/** Reads a mark from `src/assets/brands`, so the README shows the same logo as the product. */
function brandLogo(file: string): LogoButton["logo"] {
  const $ = cheerio.load(readFileSync(join(BRANDS_DIR, `${file}.svg`), "utf8"), { xml: true });
  const svg = $("svg");
  svg.find("title").remove();
  const viewBox = svg.attr("viewBox");
  if (!viewBox) {
    throw new Error(`${file}.svg has no viewBox`);
  }
  return { markup: svg.html() ?? "", viewBox };
}

const LOGO_BUTTONS: readonly LogoButton[] = [
  {
    color: "#d97757",
    label: "Add to Claude",
    logo: brandLogo("anthropic"),
    name: "add-to-claude",
    width: 158,
  },
  {
    color: "#ffffff",
    label: "Add to ChatGPT",
    logo: brandLogo("openai"),
    name: "add-to-chatgpt",
    width: 168,
  },
  {
    color: "#ffffff",
    label: "Add to Grok",
    logo: brandLogo("grok"),
    name: "add-to-grok",
    width: 142,
  },
  {
    color: "#ffffff",
    label: "Add to Hermes",
    logo: brandLogo("hermes"),
    name: "add-to-hermes",
    width: 162,
  },
  { color: "#5865f2", label: "Discord", logo: brandLogo("discord"), name: "discord", width: 118 },
  { color: "#ff4500", label: "Reddit", logo: brandLogo("reddit"), name: "reddit", width: 110 },
];

function logoButtonHtml({ color, label, logo }: LogoButton): string {
  const markup = logo.markup.replaceAll("currentColor", color);
  return `<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#000000;border:1px solid #a6a6a6;border-radius:8px;color:#ffffff;font-family:Lexend">
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="${logo.viewBox}" fill="${color}" fill-rule="evenodd">${markup}</svg>
    <div style="margin-left:9px;font-size:14px;line-height:18px;font-weight:500">${label}</div>
  </div>`;
}

/**
 * Puts the website hero screenshot on a laptop. The area around the laptop is transparent, so it
 * sits on the light and the dark GitHub theme.
 */
async function drawLaptop(): Promise<void> {
  const canvas = { height: 1062, width: 2000 };
  const screen = { height: 900, left: 200, radius: 10, top: 40, width: 1600 };
  const frame = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}">
    <defs>
      <linearGradient id="deck" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stop-color="#d5d7dc"/><stop offset="0.45" stop-color="#a9acb4"/><stop offset="1" stop-color="#6f727a"/>
      </linearGradient>
      <linearGradient id="notch" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stop-color="#7d8088"/><stop offset="0.12" stop-color="#b9bcc3"/><stop offset="0.88" stop-color="#b9bcc3"/><stop offset="1" stop-color="#7d8088"/>
      </linearGradient>
    </defs>
    <path d="M166 1000V48a46 46 0 0 1 46-46h1576a46 46 0 0 1 46 46v952z" fill="#0b0b0d" stroke="#8b8e96" stroke-width="4"/>
    <circle cx="1000" cy="21" r="5" fill="#2b2d33"/>
    <path d="M20 990h1960v22c0 26-40 46-110 46H130c-70 0-110-20-110-46z" fill="url(#deck)"/>
    <path d="M850 990h300v6c0 12-10 20-24 20H874c-14 0-24-8-24-20z" fill="url(#notch)"/>
  </svg>`;
  const corners = `<svg xmlns="http://www.w3.org/2000/svg" width="${screen.width}" height="${screen.height}"><rect width="100%" height="100%" rx="${screen.radius}"/></svg>`;
  const display = await sharp(SCREENSHOT_FILE)
    .resize(screen.width, screen.height)
    .composite([{ blend: "dest-in", input: Buffer.from(corners) }])
    .png()
    .toBuffer();
  await sharp(Buffer.from(frame))
    .composite([{ input: display, left: screen.left, top: screen.top }])
    .webp({ quality: 90 })
    .toFile(join(OUT_DIR, "bondery-laptop.webp"));
}

const fonts = [{ data: readFileSync(FONT_FILE), name: "Lexend" }];

async function drawButton(name: string, html: string, width: number, height: number) {
  const svg = await renderSvg(html, { fonts, height, width });
  writeFileSync(join(OUT_DIR, `${name}.svg`), `${svg.trim()}\n`, "utf8");
}

mkdirSync(OUT_DIR, { recursive: true });
await Promise.all([
  ...BUTTONS.map((button) => drawButton(button.name, buttonHtml(button), button.width, HEIGHT)),
  ...LOGO_BUTTONS.map((button) =>
    drawButton(button.name, logoButtonHtml(button), button.width, LOGO_BUTTON_HEIGHT),
  ),
  drawLaptop(),
]);

console.log(
  `Wrote ${BUTTONS.length + LOGO_BUTTONS.length} buttons and the laptop to .github/assets`,
);
