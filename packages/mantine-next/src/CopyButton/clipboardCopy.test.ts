import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { MantineProvider } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CopyFailureAlert } from "#CopyButton/CopyFailureAlert.js";
import {
  type ClipboardCopyState,
  createClipboardCopyController,
  FAILED_DURATION_MS,
} from "#CopyButton/clipboardCopyController.js";
import { copyFeedback } from "#CopyButton/copyFeedback.js";
import { writeToClipboard } from "#CopyButton/writeToClipboard.js";

const COPIED_MS = 2000;
const LABELS = { copiedLabel: "Copied!", copyFailedLabel: "Couldn't copy", copyLabel: "Copy" };

type WriteText = (text: string) => Promise<void>;

const realNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");

/** Replaces `navigator`. Without `writeText` the page has no clipboard, as on plain http. */
function setClipboard(writeText?: WriteText) {
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: writeText ? { clipboard: { writeText } } : {},
  });
}

function trackedController() {
  const states: ClipboardCopyState[] = [];
  const controller = createClipboardCopyController((state) => {
    states.push(state);
  });
  return { controller, states };
}

beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));

afterEach(() => {
  mock.timers.reset();
  if (realNavigator) {
    Object.defineProperty(globalThis, "navigator", realNavigator);
  }
});

describe("writeToClipboard", () => {
  it("rejects instead of throwing when the page has no clipboard", async () => {
    setClipboard();
    const write = writeToClipboard("text");
    await assert.rejects(write, TypeError);
  });
});

describe("clipboard copy state", () => {
  it("shows copied, calls onCopied, then goes back to idle", async () => {
    const written: string[] = [];
    setClipboard(async (text) => {
      written.push(text);
    });
    const { controller, states } = trackedController();
    const onCopied = mock.fn();

    await controller.copy({ onCopied, value: () => "text" });
    assert.deepEqual(written, ["text"]);
    assert.equal(states.at(-1), "copied");
    assert.equal(onCopied.mock.callCount(), 1);

    mock.timers.tick(COPIED_MS);
    assert.equal(states.at(-1), "idle");
  });

  for (const [name, writeText] of [
    ["the browser rejects the write", () => Promise.reject(new Error("denied"))],
    ["the page has no clipboard", undefined],
  ] as const) {
    it(`shows failed for longer than copied when ${name}`, async () => {
      setClipboard(writeText);
      const { controller, states } = trackedController();
      const onCopied = mock.fn();

      await controller.copy({ onCopied, value: "text" });
      assert.equal(states.includes("copied"), false);
      assert.equal(states.at(-1), "failed");
      assert.equal(onCopied.mock.callCount(), 0);

      mock.timers.tick(COPIED_MS);
      assert.equal(states.at(-1), "failed");
      mock.timers.tick(FAILED_DURATION_MS - COPIED_MS);
      assert.equal(states.at(-1), "idle");
    });
  }

  it("clears the old timer when a new copy starts", async () => {
    setClipboard(() => Promise.resolve());
    const { controller, states } = trackedController();

    await controller.copy({ value: "first" });
    mock.timers.tick(COPIED_MS - 1);
    await controller.copy({ value: "second" });
    mock.timers.tick(1);

    assert.equal(states.at(-1), "copied");
  });

  it("ignores the late result of an older copy", async () => {
    let rejectFirst: (error: Error) => void = () => undefined;
    setClipboard((text) =>
      text === "first"
        ? new Promise((_resolve, reject) => {
            rejectFirst = reject;
          })
        : Promise.resolve(),
    );
    const { controller, states } = trackedController();

    const first = controller.copy({ value: "first" });
    await controller.copy({ value: "second" });
    rejectFirst(new Error("denied"));
    await first;

    assert.equal(states.at(-1), "copied");
  });

  it("reports nothing after cancel, which runs on unmount", async () => {
    setClipboard(() => Promise.resolve());
    const { controller, states } = trackedController();

    await controller.copy({ value: "text" });
    controller.cancel();
    const { length } = states;
    mock.timers.tick(COPIED_MS);

    assert.equal(states.length, length);
  });
});

describe("copy feedback", () => {
  it("turns red and opens the tooltip only after a failure", () => {
    const failed = copyFeedback("failed", LABELS);
    assert.equal(failed.color, "red");
    assert.equal(failed.label, "Couldn't copy");
    assert.equal(failed.isTooltipOpen, true);
    assert.equal(copyFeedback("copied", LABELS).isTooltipOpen, false);
    assert.equal(copyFeedback("idle", LABELS).isTooltipOpen, false);
  });

  it("fills the live region only after a failure", () => {
    const render = (state: ClipboardCopyState) =>
      renderToStaticMarkup(
        createElement(
          MantineProvider,
          null,
          createElement(CopyFailureAlert, { label: "Copy problem", state }),
        ),
      );

    assert.equal(render("idle").includes('role="alert"'), true);
    assert.equal(render("idle").includes("Copy problem"), false);
    assert.equal(render("failed").includes("Copy problem"), true);
  });
});
