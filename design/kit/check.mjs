import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

// Playwright is a dependency of the webapp, not of the repo root.
const requireFromWebapp = createRequire(new URL("../../apps/webapp/package.json", import.meta.url));
const { chromium } = requireFromWebapp("@playwright/test");

/** Widths of the board in a chat: next to a side panel, and in a narrow window. */
const BOARD_WIDTHS = [900, 420];
/** A taller image gets too small to read when an agent opens it. */
const PREVIEW_HEIGHT = 1700;

/** Runs in the page. Returns one sentence per problem. */
function findLayoutProblems() {
  const tolerance = 1.5;
  const problems = [];
  const nameOf = (screen) => screen.dataset.title ?? "A screen without a title";

  if (document.documentElement.scrollWidth > document.documentElement.clientWidth + tolerance) {
    problems.push(`The board is wider than the chat at ${window.innerWidth}px.`);
  }
  for (const screen of document.querySelectorAll(".wf-screen")) {
    const edge = screen.getBoundingClientRect();
    const keyboard = screen.querySelector(".wf-keyboard");
    const bottom = keyboard ? keyboard.getBoundingClientRect().top : edge.bottom;
    let deepest = edge.top;
    for (const element of screen.querySelectorAll("*")) {
      if (element.closest("svg, .wf-keyboard, .wf-shade") && element.tagName !== "svg") {
        continue;
      }
      const box = element.getBoundingClientRect();
      if (box.width === 0) {
        continue;
      }
      if (box.right > edge.right + tolerance || box.left < edge.left - tolerance) {
        problems.push(
          `${nameOf(screen)}: "${element.textContent.trim().slice(0, 40)}" is cut off at the side.`,
        );
        break;
      }
      // A container fills the screen by design, so only its content can be too low.
      if (element.childElementCount === 0 && !element.closest(".wf-keyboard")) {
        deepest = Math.max(deepest, box.bottom);
      }
    }
    if (deepest > bottom + tolerance && !("scrollable" in screen.dataset)) {
      const cover = keyboard
        ? "the keyboard covers the content"
        : "the content is cut off at the bottom";
      problems.push(`${nameOf(screen)}: ${cover}.`);
    }
    for (const button of screen.querySelectorAll(".wf-button")) {
      const label = button.querySelector(".wf-button-label");
      const text = label.getBoundingClientRect();
      const badge = button.querySelector(".wf-button-badge")?.getBoundingClientRect();
      const isBeside = badge && badge.top < text.bottom && badge.bottom > text.top;
      if (isBeside && badge.left < text.right + 2) {
        problems.push(`${nameOf(screen)}: the badge touches the label of "${label.textContent}".`);
      }
    }
  }
  return problems;
}

/** Runs in the page. The colors of each element inside the screens. */
function readScreenColors() {
  return [...document.querySelectorAll(".wf-screen, .wf-screen *")].map((element) => {
    const { backgroundColor, borderTopColor, color } = getComputedStyle(element);
    const screen = element.closest(".wf-screen").dataset.title ?? "A screen without a title";
    return { colors: `${backgroundColor} ${borderTopColor} ${color}`, screen };
  });
}

/** Runs in the page. Does what Orca does when the chat is dark. */
function turnChatDark() {
  document.documentElement.classList.add("dark");
  document.documentElement.dataset.theme = "dark";
  document.documentElement.style.colorScheme = "dark";
  document.documentElement.style.setProperty("--background", "#0a0a0a");
  document.documentElement.style.setProperty("--foreground", "#fafafa");
}

async function findThemeProblems(page) {
  const before = await page.evaluate(readScreenColors);
  await page.evaluate(turnChatDark);
  const after = await page.evaluate(readScreenColors);
  const changed = after.filter(({ colors }, index) => colors !== before[index].colors);
  return [...new Set(changed.map(({ screen }) => screen))].map(
    (screen) => `${screen}: its colors change when the chat is dark.`,
  );
}

async function takePreviews(page, previewPath) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const [width] = BOARD_WIDTHS;
  const paths = [];
  for (let top = 0; top < height; top += PREVIEW_HEIGHT) {
    const path = previewPath(paths.length + 1);
    // biome-ignore lint/performance/noAwaitInLoops: one page takes one screenshot at a time
    await page.screenshot({
      clip: { height: Math.min(PREVIEW_HEIGHT, height - top), width, x: 0, y: top },
      fullPage: true,
      path,
    });
    paths.push(path);
  }
  return paths;
}

/**
 * Opens the board in a browser. Returns its problems and the preview images.
 *
 * @param file Path of the HTML page.
 * @param previewPath Gives the path of preview image 1, 2 and so on.
 */
export async function checkBoard(file, previewPath) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(file).href);
    // Text has other widths in the fallback font, so the result would be about another page.
    const hasFont = await page.evaluate(async () => {
      // A board with only images has no text in this font, and then the browser does not load it.
      await document.fonts.load("16px Lexend");
      await document.fonts.ready;
      return [...document.fonts].some(
        ({ family, status }) => family.includes("Lexend") && status === "loaded",
      );
    });
    const problems = hasFont
      ? []
      : ["The Lexend font did not load, so the widths are not reliable."];
    for (const width of BOARD_WIDTHS) {
      // biome-ignore lint/performance/noAwaitInLoops: the widths share one page
      await page.setViewportSize({ height: 900, width });
      problems.push(...(await page.evaluate(findLayoutProblems)));
    }
    await page.setViewportSize({ height: 900, width: BOARD_WIDTHS[0] });
    const previews = await takePreviews(page, previewPath);
    problems.push(...(await findThemeProblems(page)));
    return { previews, problems: [...new Set(problems)] };
  } finally {
    await browser.close();
  }
}
