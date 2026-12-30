import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as cheerio from "cheerio";
import sharp, { type Sharp } from "sharp";
import { render, renderSvg } from "takumi-js";

/**
 * Draws the images of the root `README.md`: the buttons, the app on a laptop and a phone,
 * and the hub diagram.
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
/** `pnpm --filter webapp run hero-shot -g person-phone` captures it. */
const PHONE_SCREENSHOT_FILE = join(__dirname, "readme/person-phone.png");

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

/** Cuts the corners of a picture, so it fits the screen of a device. */
async function roundCorners(image: Sharp, width: number, height: number, radius: number) {
  const corners = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" rx="${radius}"/></svg>`;
  return await image
    .composite([{ blend: "dest-in", input: Buffer.from(corners) }])
    .png()
    .toBuffer();
}

/** A person page on a phone. The status bar takes the color of the top bar of the app. */
async function drawPhone(): Promise<Buffer> {
  const bezel = 13;
  const screen = { height: 810, radius: 46, width: 356 };
  const statusBar = 40;
  const width = screen.width + bezel * 2;
  const height = screen.height + bezel * 2;
  const app = await sharp(PHONE_SCREENSHOT_FILE)
    .resize(screen.width, screen.height - statusBar, { fit: "cover", position: "top" })
    .png()
    .toBuffer();
  const [red = 0, green = 0, blue = 0] = await sharp(app)
    .extract({ height: 1, left: 2, top: 2, width: 1 })
    .raw()
    .toBuffer();
  const filled = await sharp({
    create: { ...screen, background: { b: blue, g: green, r: red }, channels: 4 },
  })
    .composite([{ input: app, left: 0, top: statusBar }])
    .png()
    .toBuffer();
  const display = await roundCorners(sharp(filled), screen.width, screen.height, screen.radius);
  const frame = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect x="2" y="2" width="${width - 4}" height="${height - 4}" rx="${screen.radius + bezel - 2}" fill="#0b0b0d" stroke="#8b8e96" stroke-width="4"/></svg>`;
  const camera = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="26"><rect width="96" height="26" rx="13" fill="#000000"/></svg>`;
  return await sharp(Buffer.from(frame))
    .composite([
      { input: display, left: bezel, top: bezel },
      { input: Buffer.from(camera), left: (width - 96) / 2, top: bezel + 10 },
    ])
    .png()
    .toBuffer();
}

/**
 * Puts the website hero screenshot on a laptop, with a phone in front of its right corner. The
 * area around the devices is transparent, so it sits on the light and the dark GitHub theme.
 */
async function drawDevices(): Promise<void> {
  const canvas = { height: 1062, width: 2140 };
  const phone = { left: 1754, top: 222 };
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
  const display = await roundCorners(
    sharp(SCREENSHOT_FILE).resize(screen.width, screen.height),
    screen.width,
    screen.height,
    screen.radius,
  );
  await sharp(Buffer.from(frame))
    .composite([
      { input: display, left: screen.left, top: screen.top },
      { input: await drawPhone(), ...phone },
    ])
    .webp({ quality: 90 })
    .toFile(join(OUT_DIR, "bondery-devices.webp"));
}

const fonts = [{ data: readFileSync(FONT_FILE), name: "Lexend" }];

async function drawButton(name: string, html: string, width: number, height: number) {
  const svg = await renderSvg(html, { fonts, height, width });
  writeFileSync(join(OUT_DIR, `${name}.svg`), `${svg.trim()}\n`, "utf8");
}

interface HubCard {
  /** Vertical centre on the canvas. */
  centerY: number;
  /** File names in `src/assets/brands`. An empty list shows the code icon. */
  logos: readonly string[];
  subtitle: string;
  title: string;
}

/** Contacts come in from these. The arrow points to Bondery. */
const HUB_SOURCES: readonly HubCard[] = [
  {
    centerY: 220,
    logos: ["linkedin-app", "instagram"],
    subtitle: "Save with the browser extension",
    title: "LinkedIn and Instagram",
  },
  {
    centerY: 440,
    logos: ["google-contacts", "ios-contacts", "microsoft-outlook"],
    subtitle: "Import a file",
    title: "Your old address books",
  },
];

/** These read from Bondery and write to it. The arrow points both ways. */
const HUB_CLIENTS: readonly HubCard[] = [
  {
    centerY: 110,
    logos: ["apple", "android", "thunderbird"],
    subtitle: "Two-way sync with CardDAV",
    title: "Phone and computer",
  },
  {
    centerY: 330,
    logos: ["anthropic", "openai", "grok", "hermes"],
    subtitle: "Read and write with MCP",
    title: "AI agents",
  },
  { centerY: 550, logos: [], subtitle: "Read and write with the API", title: "Your own apps" },
];

const HUB_THEMES = {
  dark: { border: "#3d444d", card: "#151b23", line: "#8b949e", muted: "#9198a1", text: "#f0f6fc" },
  light: { border: "#d1d9e0", card: "#ffffff", line: "#818b98", muted: "#59636e", text: "#1f2328" },
} as const;

/** One-colour marks that follow the text colour, so they stay visible on both themes. */
const SINGLE_COLOR_LOGOS = new Set(["apple", "grok", "hermes", "openai"]);

const HUB = { cardHeight: 200, cardWidth: 560, height: 660, iconSize: 190, width: 1660 } as const;
const HUB_LOGO_SIZE = 56;

async function logoImage(name: string, textColor: string): Promise<string> {
  const $ = cheerio.load(readFileSync(join(BRANDS_DIR, `${name}.svg`), "utf8"), { xml: true });
  if (SINGLE_COLOR_LOGOS.has(name)) {
    $("[fill]").removeAttr("fill");
    $("svg").attr("fill", textColor);
  }
  const pixels = String(HUB_LOGO_SIZE * 2);
  const svg = $("svg");
  // Without a viewBox, a new size crops the drawing instead of scaling it.
  const viewBox = svg.attr("viewBox") ?? `0 0 ${svg.attr("width")} ${svg.attr("height")}`;
  svg.attr({ height: pixels, viewBox, width: pixels });
  // Only the svg element: apple.svg starts with a byte order mark, which sharp rejects.
  const png = await sharp(Buffer.from($.xml("svg")))
    .png()
    .toBuffer();
  return `<img src="data:image/png;base64,${png.toString("base64")}" width="${HUB_LOGO_SIZE}" height="${HUB_LOGO_SIZE}" style="margin-right:16px" />`;
}

async function hubCardHtml(card: HubCard, left: number, theme: keyof typeof HUB_THEMES) {
  const colors = HUB_THEMES[theme];
  const logos = await Promise.all(card.logos.map((name) => logoImage(name, colors.text)));
  const codeIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="${HUB_LOGO_SIZE}" height="${HUB_LOGO_SIZE}" viewBox="0 0 24 24" fill="none" stroke="${colors.text}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8l-4 4l4 4" /><path d="M17 8l4 4l-4 4" /><path d="M14 4l-4 16" /></svg>`;

  return `<div style="position:absolute;display:flex;flex-direction:column;justify-content:center;left:${left}px;top:${card.centerY - HUB.cardHeight / 2}px;width:${HUB.cardWidth}px;height:${HUB.cardHeight}px;padding:0 32px;background:${colors.card};border:2px solid ${colors.border};border-radius:24px">
    <div style="display:flex;margin-bottom:14px">${logos.length > 0 ? logos.join("") : codeIcon}</div>
    <div style="font-size:33px;line-height:42px;font-weight:600;color:${colors.text}">${card.title}</div>
    <div style="font-size:27px;line-height:36px;color:${colors.muted}">${card.subtitle}</div>
  </div>`;
}

/** A curve between a card and the hub, with an arrowhead at each end that receives data. */
function hubArrow(fromX: number, fromY: number, toX: number, toY: number, isTwoWay: boolean) {
  const middleX = (fromX + toX) / 2;
  const head = (x: number, y: number, direction: number) =>
    `<path d="M${x - 16 * direction} ${y - 12}L${x} ${y}L${x - 16 * direction} ${y + 12}" />`;
  return `<path d="M${fromX} ${fromY}C${middleX} ${fromY} ${middleX} ${toY} ${toX} ${toY}" />${head(toX, toY, 1)}${isTwoWay ? head(fromX, fromY, -1) : ""}`;
}

/** Shows Bondery as the hub: contacts come in from the left, and apps on the right share them. */
async function drawHub(theme: keyof typeof HUB_THEMES): Promise<void> {
  const centerX = HUB.width / 2;
  const centerY = HUB.height / 2;
  const gap = 14;
  const hubLeft = centerX - HUB.iconSize / 2;
  const hubRight = centerX + HUB.iconSize / 2;
  const clientsLeft = HUB.width - HUB.cardWidth;
  const arrows = [
    ...HUB_SOURCES.map((card, index) =>
      hubArrow(
        HUB.cardWidth + gap,
        card.centerY,
        hubLeft - gap,
        centerY + (index * 2 - 1) * 28,
        false,
      ),
    ),
    ...HUB_CLIENTS.map((card, index) =>
      hubArrow(hubRight + gap, centerY + (index - 1) * 56, clientsLeft - gap, card.centerY, true),
    ),
  ];
  const cards = await Promise.all([
    ...HUB_SOURCES.map((card) => hubCardHtml(card, 0, theme)),
    ...HUB_CLIENTS.map((card) => hubCardHtml(card, clientsLeft, theme)),
  ]);
  const icon = readFileSync(join(__dirname, "../src/assets/icon.svg")).toString("base64");
  const html = `<div style="position:relative;display:flex;width:100%;height:100%;font-family:Lexend">
    <svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;left:0;top:0" width="${HUB.width}" height="${HUB.height}" viewBox="0 0 ${HUB.width} ${HUB.height}" fill="none" stroke="${HUB_THEMES[theme].line}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${arrows.join("")}</svg>
    ${cards.join("")}
    <img src="data:image/svg+xml;base64,${icon}" style="position:absolute;left:${hubLeft}px;top:${centerY - HUB.iconSize / 2}px" width="${HUB.iconSize}" height="${HUB.iconSize}" />
  </div>`;
  const png = await render(html, { fonts, format: "png", height: HUB.height, width: HUB.width });
  await sharp(png)
    .webp({ quality: 92 })
    .toFile(join(OUT_DIR, `bondery-hub-${theme}.webp`));
}

mkdirSync(OUT_DIR, { recursive: true });
await Promise.all([
  ...BUTTONS.map((button) => drawButton(button.name, buttonHtml(button), button.width, HEIGHT)),
  ...LOGO_BUTTONS.map((button) =>
    drawButton(button.name, logoButtonHtml(button), button.width, LOGO_BUTTON_HEIGHT),
  ),
  drawDevices(),
  drawHub("light"),
  drawHub("dark"),
]);

console.log(
  `Wrote ${BUTTONS.length + LOGO_BUTTONS.length} buttons, the devices and the hub to .github/assets`,
);
