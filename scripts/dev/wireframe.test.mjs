import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test as it } from "node:test";
import { listFlows, loadFlow } from "../../design/kit/flows.mjs";
import { listImages } from "../../design/kit/images.mjs";
import { kit } from "../../design/kit/index.mjs";
import { buildPage } from "../../design/kit/page.mjs";
import { BRAND_PRIMARY_HOVER } from "../../packages/branding/src/colors.ts";

/** Orca shows a page only below this size. */
const MAX_PAGE_BYTES = 512 * 1024;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gu;
const BROKEN_VALUE = /undefined|\[object Object\]/u;
const UNKNOWN_ICON = /no icon "NoSuchIcon"/u;
const UNKNOWN_DRAWING = /No drawing "nothing"/u;
const NEEDS_STATUS = /needs a status/u;

const CAPTURE = /\/captures\/(?<flow>[\w-]+)\/(?<scene>[\w-]+)\.png$/u;

/**
 * The command takes the image of a scene on each run, and Git ignores it. So a clean checkout has
 * the scene in the source of the board, but not its image.
 */
function assertScene(flow, name, capture) {
  assert.equal(capture.flow, name, "a board shows only its own scenes");
  assert.ok(flow.scenes, `${name} does not export scenes`);
  const lines = readFileSync(flow.scenes, "utf8").split("\n");
  const hasScene = lines.some((line) =>
    [`"${capture.scene}":`, `${capture.scene}:`].some((key) => line.trim().startsWith(key)),
  );
  assert.ok(hasScene, `${name} has no scene "${capture.scene}"`);
}

for (const name of listFlows()) {
  it(`the board "${name}" builds`, async () => {
    const flow = await loadFlow(name);
    const page = buildPage(flow);
    assert.ok(flow.title);
    assert.ok(Buffer.byteLength(page) < MAX_PAGE_BYTES, "the page is too large for a chat");
    assert.doesNotMatch(page, BROKEN_VALUE);
    for (const path of listImages(page)) {
      const capture = CAPTURE.exec(path)?.groups;
      if (capture) {
        assertScene(flow, name, capture);
        continue;
      }
      const file = new URL(`../../design/flows/${path}`, import.meta.url);
      assert.ok(existsSync(file), `${path} does not exist`);
    }
    for (const email of page.match(EMAIL) ?? []) {
      assert.ok(email.endsWith("@example.com"), `${email} is not a sample address`);
    }
  });
}

it("the colors come from the brand package", () => {
  const page = buildPage({ render: () => [], status: "proposed", title: "Empty" });
  assert.ok(page.includes(`--wf-primary: ${BRAND_PRIMARY_HOVER};`));
});

it("a wrong name fails with a clear message", () => {
  assert.throws(() => kit.icon("NoSuchIcon"), UNKNOWN_ICON);
  assert.throws(() => kit.glassArt("nothing", 100), UNKNOWN_DRAWING);
  assert.throws(
    () => buildPage({ render: () => [], status: "done", title: "Wrong" }),
    NEEDS_STATUS,
  );
});

it("the theme sits on the screen, and the last used badge sits in the button", () => {
  const screen = kit.phone(
    { theme: "dark", title: "Log in" },
    kit.buttonStack({}, { badge: "Last used", label: "Continue", tone: "github" }),
  );
  assert.ok(screen.includes('data-theme="dark"'));
  assert.ok(
    screen.includes(
      'data-tone="github"><span class="wf-button-label">Continue</span><span class="wf-button-badge">Last used</span></div>',
    ),
  );
});
