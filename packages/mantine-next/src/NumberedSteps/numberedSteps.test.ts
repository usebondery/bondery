import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MantineProvider } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { markerFontSize } from "#NumberedSteps/markerFontSize.js";
import { NumberedStepMarker, NumberedSteps } from "#NumberedSteps/NumberedSteps.js";

function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(createElement(MantineProvider, null, element));
}

describe("markerFontSize", () => {
  it("grows the number with the marker", () => {
    assert.equal(markerFontSize(22), "xs");
    assert.equal(markerFontSize(32), "sm");
    assert.equal(markerFontSize(44), "md");
  });
});

describe("numbered steps", () => {
  it("renders an ordered list with the position as the number", () => {
    const html = render(
      createElement(NumberedSteps, {
        steps: [
          { content: "First", id: "a" },
          { content: "Second", id: "b" },
        ],
      }),
    );

    assert.equal(html.includes("<ol"), true);
    assert.equal(html.match(/<li/gu)?.length, 2);
    assert.equal(html.includes(">1<"), true);
    assert.equal(html.includes(">2<"), true);
    assert.equal(html.includes("First"), true);
  });

  it("shows an explicit number instead of the position", () => {
    const html = render(
      createElement(NumberedSteps, { steps: [{ content: "Skipped", id: "a", number: 4 }] }),
    );

    assert.equal(html.includes(">4<"), true);
    assert.equal(html.includes(">1<"), false);
  });

  it("renders a marker alone", () => {
    const html = render(
      createElement(NumberedStepMarker, { number: 7, size: 44, variant: "light" }),
    );

    assert.equal(html.includes(">7<"), true);
  });
});
