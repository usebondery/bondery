import { mkdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// The packages of a scene are dependencies of the webapp. Its `tsx` brings `esbuild`.
const requireFromWebapp = createRequire(new URL("../../apps/webapp/package.json", import.meta.url));
const { build } = createRequire(requireFromWebapp.resolve("tsx"))("esbuild");
const { chromium } = requireFromWebapp("@playwright/test");

const WEBAPP_DIR = fileURLToPath(new URL("../../apps/webapp", import.meta.url));
const CAPTURES_DIR = fileURLToPath(new URL("../../.temp/wireframes/captures", import.meta.url));
const FONT_URL = "https://fonts.googleapis.com/css2?family=Lexend:wght@400..700&display=swap";
const ICON_IMPORT = /import \{(?<names>[^}]+)\} from "@tabler\/icons-react";/gu;
const ICONS_DIR = join(WEBAPP_DIR, "node_modules/@tabler/icons-react/dist/esm/icons").replaceAll(
  "\\",
  "/",
);
// biome-ignore lint/style/useUnicodeRegex: esbuild reads the filter in Go, which has no `u` flag
const SOURCE_FILE = /\.tsx?$/;
/** Sharp text on a screen with a high density. */
const PIXEL_RATIO = 2;
/** A page without an animation for this many frames is ready. */
const STILL_FRAMES = 20;

/**
 * Imports each icon from its own file, as Next does. Through the index, esbuild reads thousands of
 * icon files, and a board takes more than a minute.
 */
const directIcons = {
  name: "direct-icons",
  setup({ onLoad }) {
    onLoad({ filter: SOURCE_FILE }, async ({ path }) => {
      const source = await readFile(path, "utf8");
      const contents = source.replace(ICON_IMPORT, (_match, names) =>
        names
          .split(",")
          .map((name) => name.trim())
          .filter((name) => name && !name.startsWith("type "))
          .map((name) => `import ${name} from "${ICONS_DIR}/${name}.mjs";`)
          .join(""),
      );
      return { contents, loader: path.endsWith("x") ? "tsx" : "ts" };
    });
  },
};

/** Runs in the page. Dialogs and popovers place themselves after the first paint, then fade in. */
async function waitUntilStill(frames) {
  for (let still = 0; still < frames; still += 1) {
    // biome-ignore lint/performance/noAwaitInLoops: one frame comes after the other
    await new Promise(requestAnimationFrame);
    if (document.getAnimations().length > 0) {
      still = 0;
    }
  }
}

async function bundle(entry) {
  const { outputFiles } = await build({
    alias: { "@": join(WEBAPP_DIR, "src") },
    bundle: true,
    conditions: ["@bondery/source"],
    define: {
      // A scene is one inline script, so it has no address. `AnthropicIcon` builds a URL from it.
      "import.meta.url": '"https://scene.test/scene.js"',
      "process.env.NODE_ENV": '"production"',
    },
    entryPoints: [entry],
    format: "iife",
    jsx: "automatic",
    logLevel: "error",
    nodePaths: [join(WEBAPP_DIR, "node_modules")],
    outdir: CAPTURES_DIR,
    plugins: [directIcons],
    write: false,
  });
  const textOf = (extension) => outputFiles.find(({ path }) => path.endsWith(extension))?.text;
  return { css: textOf(".css") ?? "", js: textOf(".js") };
}

/**
 * Renders our real components in a browser and takes one image per scene.
 *
 * The entry file sets `window.scenes` to `{ name: { width, height, theme } }` and
 * `window.showScene(name)` to a function that renders one. Show an image with `kit.capture`.
 */
export async function captureScenes(flow, entry) {
  const outputDir = join(CAPTURES_DIR, flow);
  mkdirSync(outputDir, { recursive: true });
  const { css, js } = await bundle(fileURLToPath(entry));
  const browser = await chromium.launch();
  const capture = async (name, { height, width }) => {
    const page = await browser.newPage({
      deviceScaleFactor: PIXEL_RATIO,
      viewport: { height, width },
    });
    const errors = [];
    page.on("pageerror", (error) => {
      errors.push(error.message);
    });
    await page.setContent(
      `<!doctype html><html lang="en"><head><link rel="stylesheet" href="${FONT_URL}"></head><body><div id="root"></div></body></html>`,
    );
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: js });
    await page.evaluate((scene) => window.showScene(scene), name);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(waitUntilStill, STILL_FRAMES);
    const isWide = await page.evaluate(() => {
      // A dialog focuses its first button. After a tap or a click, a browser shows no ring there.
      if (!document.activeElement.matches("input, textarea")) {
        document.activeElement.blur();
      }
      // The person tapped the open tab, so it is in view.
      document.querySelector('[role="tab"][data-active]')?.scrollIntoView({ inline: "center" });
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    if (isWide) {
      errors.push("the content is wider than the screen");
    }
    await page.screenshot({ path: join(outputDir, `${name}.png`) });
    await page.close();
    return errors.map((error) => `${name}: ${error}`);
  };
  try {
    const page = await browser.newPage();
    await page.setContent('<div id="root"></div>');
    await page.addScriptTag({ content: js });
    const scenes = Object.entries(await page.evaluate(() => window.scenes));
    await page.close();
    return (await Promise.all(scenes.map(([name, size]) => capture(name, size)))).flat();
  } finally {
    await browser.close();
  }
}
