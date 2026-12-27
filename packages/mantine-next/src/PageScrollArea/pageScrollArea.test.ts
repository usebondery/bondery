import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MantineProvider } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PageScrollArea, type PageScrollAreaProps } from "#PageScrollArea/PageScrollArea.js";

const VIEWPORT_STYLE = /style="(?<style>[^"]*)" class="[^"]*mantine-ScrollArea-viewport/u;
const CONTENT_STYLE = /mantine-ScrollArea-content" style="(?<style>[^"]*)"/u;

function render(props: PageScrollAreaProps) {
  const html = renderToStaticMarkup(
    createElement(MantineProvider, null, createElement(PageScrollArea, props, "Page")),
  );
  return {
    content: html.match(CONTENT_STYLE)?.groups?.["style"] ?? "",
    viewport: html.match(VIEWPORT_STYLE)?.groups?.["style"] ?? "",
  };
}

describe("page scroll area", () => {
  it("scrolls down only and lets the content grow", () => {
    const { content, viewport } = render({});
    assert.ok(viewport.includes("overflow-y:auto"));
    assert.ok(viewport.includes("overflow-x:hidden"));
    assert.ok(content.includes("min-height:100%"));
  });

  it("does not scroll while it is locked", () => {
    const { content, viewport } = render({ locked: true });
    assert.ok(viewport.includes("overflow-y:hidden"));
    assert.ok(content.includes("overflow:hidden"));
  });

  it("keeps its layout when a page adds padding", () => {
    const { content } = render({ styles: { content: { padding: 16 } } });
    assert.ok(content.includes("padding:16px"));
    assert.ok(content.includes("flex-direction:column"));
  });
});
