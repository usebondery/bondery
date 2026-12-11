import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MantineProvider } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Checkbox } from "#Checkbox/Checkbox.js";

function render(props: Parameters<typeof Checkbox>[0]): string {
  return renderToStaticMarkup(createElement(MantineProvider, null, createElement(Checkbox, props)));
}

describe("checkbox", () => {
  it("renders the label and the input without a hint", () => {
    const html = render({ label: "Without year" });
    assert.equal(html.includes("Without year"), true);
    assert.equal(html.includes('type="checkbox"'), true);
  });

  it("renders the hint and a help icon when the hint is set", () => {
    const html = render({ hint: "Hides the year", label: "Without year" });
    assert.equal(html.includes("Without year"), true);
    assert.equal(html.includes("Hides the year"), true);
    assert.equal(html.includes("aria-describedby"), true);
  });
});
