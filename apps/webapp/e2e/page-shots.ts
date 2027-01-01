/**
 * Captures pages of the running webapp and builds one page that shows them in an Orca chat.
 *
 *   pnpm run shots -- people settings/connections --size phone,desktop --theme light,dark
 *
 * It signs in as a sample account through Mailpit and imports the sample export once. The session
 * stays in `.auth/`, so later runs start at once. Start the stack first: `pnpm run dev:webapp-api`.
 * All options: `.agents/skills/bondery-e2e-tests/references/page-shots.md`.
 */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { type Browser, chromium, devices, type Page } from "@playwright/test";
import { assertDevStackReady } from "./assert-dev-stack.mjs";
import { completeOnboardingIfNeeded } from "./complete-onboarding";
import { loginWithEmail } from "./email-login";
import {
  buildChatPage,
  type Device,
  type PageShotsOptions,
  parsePageShotsOptions,
  type Shot,
  type Step,
} from "./page-shots-options";
import { apiHeaders, ensureSampleData } from "./sample-account";
import { cleanForCapture, waitForSettledPage } from "./settled-page";

const ACCOUNT_EMAIL = "page-shots@example.test";
const DEFAULT_LANGUAGE = "en";
const USER_AGENTS: Record<Device, string | undefined> = {
  android: devices["Pixel 7"]?.userAgent,
  iphone: devices["iPhone 15"]?.userAgent,
};
/** More pages at once make `next dev` compile slower than it saves. */
const PARALLEL_SHOTS = 3;
const MAX_PAGE_HEIGHT = 6000;
const FIRST_ITEM_PATH = /^\/app\/(?<kind>person|group)\/first(?=$|[/?#])/u;

const e2eDir = dirname(fileURLToPath(import.meta.url));
const sessionPath = join(e2eDir, ".auth/page-shots.json");
const scratchDir = resolve(e2eDir, "../../../.temp/shots");

function note(message: string): void {
  process.stdout.write(`${message}\n`);
}

async function updateSettings(page: Page, data: Record<string, string>): Promise<void> {
  const response = await page.request.patch("/api/me/settings", { data, headers: apiHeaders() });
  if (!response.ok()) {
    throw new Error(`PATCH /api/me/settings -> HTTP ${response.status()} ${await response.text()}`);
  }
}

/** Opens the app with the saved session, or signs in and prepares the sample account. */
async function openSession(browser: Browser, baseURL: string): Promise<Page> {
  if (existsSync(sessionPath)) {
    const context = await browser.newContext({ baseURL, storageState: sessionPath });
    const page = await context.newPage();
    if ((await page.request.get("/api/me/settings")).ok()) {
      return page;
    }
    await context.close();
  }

  note(`Signing in as ${ACCOUNT_EMAIL}`);
  const page = await (await browser.newContext({ baseURL })).newPage();
  await loginWithEmail(page, ACCOUNT_EMAIL);
  await completeOnboardingIfNeeded(page);
  await ensureSampleData(page);
  await page.request.patch("/api/me/settings/getting-started-dismiss", { headers: apiHeaders() });
  mkdirSync(dirname(sessionPath), { recursive: true });
  await page.context().storageState({ path: sessionPath });
  return page;
}

/** `/app/person/first` and `/app/group/first` open the first item of the sample account. */
async function resolveFirstItem(page: Page, path: string): Promise<string> {
  const kind = FIRST_ITEM_PATH.exec(path)?.groups?.["kind"];
  if (!kind) {
    return path;
  }
  const resource = kind === "person" ? "contacts" : "groups";
  const response = await page.request.get(`/api/${resource}?limit=1`);
  const body = (await response.json()) as Record<string, { id: string }[] | undefined>;
  const id = body[resource]?.[0]?.id;
  if (!id) {
    throw new Error(`The sample account has no ${kind} (HTTP ${response.status()})`);
  }
  return path.replace("/first", `/${id}`);
}

/** Finds a visible control by its exact accessible name. Two matches are an error that lists both. */
function control(page: Page, name: string) {
  const options = { exact: true, name };
  return page
    .getByRole("button", options)
    .or(page.getByRole("link", options))
    .or(page.getByRole("menuitem", options))
    .or(page.getByRole("tab", options))
    .or(page.getByRole("radio", options))
    .or(page.getByRole("checkbox", options))
    .or(page.getByRole("option", options))
    .filter({ visible: true });
}

async function runStep(page: Page, step: Step): Promise<void> {
  switch (step.kind) {
    case "click":
      await control(page, step.target).click();
      break;
    case "hover":
      await control(page, step.target).hover();
      break;
    case "fill":
      await page
        .getByLabel(step.target)
        .filter({ visible: true })
        .fill(step.value ?? "");
      break;
    case "press":
      await page.keyboard.press(step.target);
      break;
    case "type":
      await page.keyboard.type(step.target);
      break;
    default:
      await page.getByText(step.target).filter({ visible: true }).waitFor();
  }
}

/** The shell scrolls inside a `ScrollArea`, so a full-page capture needs a taller window. */
async function growToContent(page: Page, shot: Shot): Promise<void> {
  const height = await page.evaluate(() => {
    const hidden = [...document.querySelectorAll(".mantine-ScrollArea-viewport")].map(
      (viewport) => viewport.scrollHeight - viewport.clientHeight,
    );
    const root = document.documentElement;
    return window.innerHeight + Math.max(0, root.scrollHeight - root.clientHeight, ...hidden);
  });
  await page.setViewportSize({
    height: Math.min(Math.max(height, shot.height), MAX_PAGE_HEIGHT),
    width: shot.width,
  });
}

interface ShotResult {
  file: string;
  label: string;
  problems: string[];
  width: number;
}

interface CaptureInput {
  baseURL: string;
  browser: Browser;
  file: string;
  options: PageShotsOptions;
  outputDir: string;
  path: string;
  shot: Shot;
}

async function capture(input: CaptureInput): Promise<ShotResult> {
  const { baseURL, browser, file, options, outputDir, path, shot } = input;
  const isPhone = shot.width < 768;
  const context = await browser.newContext({
    baseURL,
    colorScheme: shot.theme,
    deviceScaleFactor: isPhone ? 2 : 1.5,
    hasTouch: isPhone,
    isMobile: isPhone,
    ...(shot.device ? { userAgent: USER_AGENTS[shot.device] } : {}),
    ...(options.isSignedOut ? {} : { storageState: sessionPath }),
    viewport: { height: shot.height, width: shot.width },
  });
  const problems: string[] = [];
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on("pageerror", (error) => {
      problems.push(`page error: ${error.message.slice(0, 160)}`);
    });

    try {
      const response = await page.goto(path, { timeout: 90_000 });
      if (response && !response.ok()) {
        problems.push(`HTTP ${response.status()}`);
      }
      await waitForSettledPage(page);
      for (const step of options.steps) {
        // biome-ignore lint/performance/noAwaitInLoops: each step acts on the result of the last one
        try {
          await runStep(page, step);
        } catch (error) {
          throw new Error(`step ${step.kind}:${step.target} did not work`, { cause: error });
        }
      }
      if (options.isFull) {
        await growToContent(page, shot);
      }
      await waitForSettledPage(page);
    } catch (error) {
      // Keep the picture of the failure: it usually shows the reason.
      const cause = error instanceof Error && error.cause instanceof Error ? error.cause : null;
      const messages = [error, cause].filter((item) => item instanceof Error);
      problems.push(`FAILED: ${messages.map((item) => item.message.split("\n")[0]).join(": ")}`);
    }

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    if (overflow > 0) {
      problems.push(`${overflow}px wider than the screen`);
    }
    await cleanForCapture(page, { hasNotifications: options.hasNotifications });
    await page.screenshot({ animations: "disabled", path: join(outputDir, file) });
  } finally {
    await context.close();
  }
  return { file, label: shot.label, problems, width: shot.width };
}

/** Runs the jobs with at most `PARALLEL_SHOTS` at once and keeps their order. */
async function runAll<T>(jobs: (() => Promise<T>)[]): Promise<T[]> {
  const results: T[] = [];
  const queue = jobs.entries();
  const worker = async () => {
    for (const [index, job] of queue) {
      // biome-ignore lint/performance/noAwaitInLoops: each worker takes one job at a time
      results[index] = await job();
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_SHOTS }, worker));
  return results;
}

async function main(): Promise<void> {
  const options = parsePageShotsOptions(process.argv.slice(2));
  const { webappUrl: baseURL } = await assertDevStackReady();

  // biome-ignore lint/suspicious/noUndeclaredEnvVars: set by Orca for a chat, not a turbo task input
  const chatDir = process.env["ORCA_CHAT_SCRATCH_DIR"];
  const outputDir = chatDir ?? scratchDir;
  mkdirSync(outputDir, { recursive: true });
  mkdirSync(scratchDir, { recursive: true });
  // A chat keeps its pages, so each run needs names of its own.
  const run = `shots-${randomBytes(3).toString("hex")}`;

  const browser = await chromium.launch();
  try {
    const session = options.isSignedOut ? null : await openSession(browser, baseURL);
    if (session && options.language) {
      await updateSettings(session, { language: options.language });
    }
    try {
      const jobs = options.shots.map((shot) => async () => {
        const path = session ? await resolveFirstItem(session, shot.path) : shot.path;
        const file = `${run}-${shot.name}.png`;
        const result = await capture({ baseURL, browser, file, options, outputDir, path, shot });
        note(`${result.problems.length > 0 ? "!!" : "ok"} ${result.label}`);
        for (const problem of result.problems) {
          note(`   ${problem}`);
        }
        return result;
      });
      const results = await runAll(jobs);

      const chatPage = join(outputDir, `${run}.html`);
      writeFileSync(chatPage, buildChatPage(results));
      const preview = await browser.newPage({ viewport: { height: 800, width: 1100 } });
      await preview.goto(pathToFileURL(chatPage).href);
      const sheet = join(scratchDir, "sheet.png");
      await preview.screenshot({ fullPage: true, path: sheet });

      note(`\nLook at all shots in one image: ${sheet}`);
      note(
        chatDir
          ? `Show them in the chat with this line:\n::orca-visual{file="${run}.html" title="${options.title.replaceAll('"', "'")}"}`
          : `Files: ${outputDir}`,
      );
      if (results.some((result) => result.problems.some((item) => item.startsWith("FAILED")))) {
        process.exitCode = 1;
      }
    } finally {
      if (session && options.language) {
        await updateSettings(session, { language: DEFAULT_LANGUAGE });
      }
    }
  } finally {
    await browser.close();
  }
}

await main();
