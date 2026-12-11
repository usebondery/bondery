import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MantineProvider } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PlatformTabs } from "#PlatformTabs/PlatformTabs.js";

function render(): string {
  return renderToStaticMarkup(
    createElement(
      MantineProvider,
      null,
      createElement(PlatformTabs, {
        defaultValue: "ios",
        items: [
          { content: "iPhone steps", label: "iPhone", value: "ios" },
          { content: "Android steps", label: "Android", value: "android" },
        ],
      }),
    ),
  );
}

describe("platform tabs", () => {
  it("puts the tab list in a Scroller so a narrow screen scrolls it sideways", () => {
    const html = render();

    assert.equal(html.includes("mantine-Scroller-root"), true);
    assert.equal(html.indexOf("mantine-Scroller-root") < html.indexOf("mantine-Tabs-list"), true);
  });

  it("renders one tab per item and only the open panel", () => {
    const html = render();

    assert.equal(html.match(/role="tab"/gu)?.length, 2);
    assert.equal(html.includes("iPhone steps"), true);
    assert.equal(html.includes("Android steps"), false);
  });
});
