import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderSvg } from "takumi-js";

/**
 * Draws the three buttons at the top of the root `README.md`.
 *
 * GitHub shows an SVG in a README as an image, and an image cannot load a web font. So Takumi
 * converts the Lexend text to outlines, and the button looks the same on every machine.
 *
 * The icons are Tabler outline icons (MIT), the set that the product uses.
 */
const __dirname = dirname(fileURLToPath(import.meta.url));
const FONT_FILE = join(__dirname, "../src/assets/fonts/Lexend.woff2");
const OUT_DIR = join(__dirname, "../../../.github/assets");

const HEIGHT = 56;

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

const fonts = [{ data: readFileSync(FONT_FILE), name: "Lexend" }];

mkdirSync(OUT_DIR, { recursive: true });
await Promise.all(
  BUTTONS.map(async (button) => {
    const svg = await renderSvg(buttonHtml(button), { fonts, height: HEIGHT, width: button.width });
    writeFileSync(join(OUT_DIR, `${button.name}.svg`), `${svg.trim()}\n`, "utf8");
  }),
);

console.log(`Wrote ${BUTTONS.length} README buttons to .github/assets`);
