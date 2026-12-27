import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createTheme, MantineProvider, Tooltip } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ActionButton, type ActionButtonProps } from "#ActionButton/ActionButton.js";

// A static render cannot hover, so the tooltip is drawn open and in place.
const theme = createTheme({
  components: { Tooltip: Tooltip.extend({ defaultProps: { opened: true, withinPortal: false } }) },
});
const REASON = "The address is missing.";
const NATIVE_DISABLED = /<button[^>]* disabled=""/u;

const render = (props: ActionButtonProps) =>
  renderToStaticMarkup(
    createElement(MantineProvider, { theme }, createElement(ActionButton, props, "Continue")),
  );

describe("action button", () => {
  it("shows the reason and stays focusable while it is off", () => {
    const html = render({ disabledReason: REASON });
    assert.ok(html.includes(REASON));
    assert.ok(html.includes('aria-disabled="true"'));
    assert.doesNotMatch(html, NATIVE_DISABLED);
  });

  it("is on without a reason", () => {
    for (const disabledReason of [undefined, null, ""]) {
      const html = render({ disabledReason });
      assert.ok(!html.includes("aria-disabled"));
      assert.ok(!html.includes('role="tooltip"'));
    }
  });

  it("shows the loader and no reason while it runs", () => {
    const html = render({ disabledReason: REASON, loading: true });
    assert.ok(!html.includes(REASON));
    assert.ok(html.includes("data-loading"));
  });
});
