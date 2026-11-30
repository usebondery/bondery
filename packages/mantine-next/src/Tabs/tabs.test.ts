import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MantineProvider } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Tabs } from "#Tabs/Tabs.js";

function render(): string {
  return renderToStaticMarkup(
    createElement(
      MantineProvider,
      null,
      createElement(Tabs, {
        defaultValue: "one",
        items: [
          { content: "First panel", label: "First", value: "one" },
          { content: "Second panel", label: "Second", value: "two" },
        ],
      }),
    ),
  );
}

describe("tabs", () => {
  it("puts the tab list in a Scroller so a narrow screen scrolls it sideways", () => {
    const html = render();

    assert.equal(html.includes("mantine-Scroller-root"), true);
    assert.equal(html.indexOf("mantine-Scroller-root") < html.indexOf("mantine-Tabs-list"), true);
  });

  it("renders one tab per item and only the open panel", () => {
    const html = render();

    assert.equal(html.match(/role="tab"/gu)?.length, 2);
    assert.equal(html.includes("First panel"), true);
    assert.equal(html.includes("Second panel"), false);
  });

  it("scrolls only the panels when maxHeight is set", () => {
    const html = renderToStaticMarkup(
      createElement(
        MantineProvider,
        null,
        createElement(Tabs, {
          items: [{ content: "Panel", label: "One", value: "one" }],
          maxHeight: "20rem",
          value: "one",
        }),
      ),
    );

    assert.equal(html.includes("mantine-ScrollArea-root"), true);
    assert.equal(
      html.indexOf("mantine-Scroller-root") < html.indexOf("mantine-ScrollArea-root"),
      true,
    );
  });
});
