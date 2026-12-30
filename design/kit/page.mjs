import { readFileSync } from "node:fs";
import {
  BRAND_PRIMARY_COLOR,
  BRAND_PRIMARY_HOVER,
  BRAND_PRIMARY_SHADES,
  BRAND_SURFACES,
  GITHUB_BRAND_COLOR,
} from "../../packages/branding/src/colors.ts";
import { CONTACT_SOCIAL_BRAND_COLORS } from "../../packages/helpers/src/socials/social-brand-colors.ts";
import { kit } from "./index.mjs";

const KIT_CSS = ["board.css", "screen.css", "sign-in.css", "app.css"]
  .map((file) => readFileSync(new URL(file, import.meta.url), "utf8"))
  .join("\n");
const FONT_URL = "https://fonts.googleapis.com/css2?family=Lexend:wght@400..700&display=swap";

const STATUS_TEXT = {
  built: "Built. The app is the source now, and this board shows the decision.",
  proposed: "Proposal. Not built yet.",
};

/** Our own logos, once for each page. The screens show them as a background. */
function logoUrl(file) {
  const svg = readFileSync(new URL(`../../packages/branding/src/assets/${file}`, import.meta.url));
  return `url("data:image/svg+xml;base64,${svg.toString("base64")}")`;
}

function variables(selector, values) {
  const lines = Object.entries(values).map(([name, value]) => `  --wf-${name}: ${value};`);
  return `${selector} {\n${lines.join("\n")}\n}`;
}

function surfaceVariables(theme) {
  const { body, border, dimmed, hover, surface, text } = BRAND_SURFACES[theme];
  return { body, border, dimmed, muted: hover, surface, text };
}

/** Colors come from the brand package, so a brand change reaches every board. */
function themeCss() {
  return [
    variables("body", {
      bondery: logoUrl("icon.svg"),
      logotype: logoUrl("logotype-white.svg"),
      "panel-from": BRAND_PRIMARY_COLOR,
      "panel-to": BRAND_PRIMARY_SHADES[7],
    }),
    variables(".wf-screen", {
      accent: BRAND_PRIMARY_HOVER,
      github: GITHUB_BRAND_COLOR,
      linkedin: CONTACT_SOCIAL_BRAND_COLORS.linkedin,
      "on-github": "#fff",
      primary: BRAND_PRIMARY_HOVER,
    }),
    variables('.wf-screen[data-theme="light"]', surfaceVariables("light")),
    variables('.wf-screen[data-theme="dark"]', {
      ...surfaceVariables("dark"),
      accent: BRAND_PRIMARY_SHADES[3],
    }),
    '.wf-screen[data-theme="light"] {\n  color-scheme: light;\n}',
    '.wf-screen[data-theme="dark"] {\n  color-scheme: dark;\n}',
  ].join("\n");
}

/** Builds the page of a flow. See `design/flows/` for the shape of a flow. */
export function buildPage({ render, status, styles = "", title }) {
  const statusText = STATUS_TEXT[status];
  if (!statusText) {
    throw new Error(`"${title}" needs a status: ${Object.keys(STATUS_TEXT).join(" or ")}.`);
  }
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${title}</title>
<style>
@import url("${FONT_URL}");
${KIT_CSS}
${themeCss()}
${styles}
</style>
<body>
<p class="wf-lead wf-muted">${statusText}</p>
${render(kit).join("\n")}
</body>
</html>
`;
}
