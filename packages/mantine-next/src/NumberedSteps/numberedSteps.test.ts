import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MantineProvider } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { markerFontSize } from "#NumberedSteps/markerFontSize.js";
import { NumberedSteps } from "#NumberedSteps/NumberedSteps.js";
import { bonderyTheme } from "../theme.js";

function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(createElement(MantineProvider, null, element));
}

describe("markerFontSize", () => {
  it("grows the number with the marker", () => {
    assert.equal(markerFontSize(22), "xs");
    assert.equal(markerFontSize(28), "sm");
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

  it("uses the compact size by default and the docs size on request", () => {
    const steps = [{ content: "Only", id: "a" }];

    assert.equal(render(createElement(NumberedSteps, { steps })).includes('data-size="sm"'), true);
    assert.equal(
      render(createElement(NumberedSteps, { size: "lg", steps })).includes('data-size="lg"'),
      true,
    );
  });

  it("shows an explicit number instead of the position", () => {
    const html = render(
      createElement(NumberedSteps, { steps: [{ content: "Skipped", id: "a", number: 4 }] }),
    );

    assert.equal(html.includes(">4<"), true);
    assert.equal(html.includes(">1<"), false);
  });

  it("gives each step body the extra class", () => {
    const html = render(
      createElement(NumberedSteps, {
        bodyClassName: "docsRhythm",
        steps: [{ content: "Body", id: "a" }],
      }),
    );

    assert.equal(html.includes("numberedStepBody docsRhythm"), true);
  });

  it("colors the markers with the primary color unless a caller picks one", () => {
    const steps = [{ content: "Only", id: "a" }];
    const renderThemed = (color?: "blue"): string =>
      renderToStaticMarkup(
        createElement(
          MantineProvider,
          { theme: bonderyTheme },
          createElement(NumberedSteps, { color, steps }),
        ),
      );

    assert.equal(renderThemed().includes("--mantine-color-branding-primary-light"), true);
    assert.equal(renderThemed().includes("--mantine-color-blue-light"), false);
    assert.equal(renderThemed("blue").includes("--mantine-color-blue-light"), true);
  });

  it("shows a custom indicator instead of a number", () => {
    const html = render(
      createElement(NumberedSteps, {
        steps: [
          { content: "Do it", id: "a" },
          {
            content: "More questions?",
            id: "help",
            indicator: createElement("svg", { "data-testid": "question-mark" }),
          },
        ],
      }),
    );

    assert.equal(html.includes('data-testid="question-mark"'), true);
    assert.equal(html.includes(">1<"), true);
    assert.equal(html.includes(">2<"), false);
  });

  it("renders a last step that holds a link", () => {
    const html = render(
      createElement(NumberedSteps, {
        steps: [
          { content: "Do it", id: "a" },
          {
            content: createElement("a", { href: "https://example.test/docs" }, "Docs"),
            id: "docs",
          },
        ],
      }),
    );

    assert.equal(html.includes('href="https://example.test/docs"'), true);
    assert.equal(html.includes(">2<"), true);
  });
});
