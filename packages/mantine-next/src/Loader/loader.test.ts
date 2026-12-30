import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Button, Loader, MantineProvider } from "@mantine/core";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { bonderyTheme } from "#theme.js";

const EMPTY_RING_RE = /<span[^>]*ringLoader[^>]*><\/span>/u;

function render(element: ReactElement): string {
  return renderToStaticMarkup(createElement(MantineProvider, { theme: bonderyTheme }, element));
}

describe("ring loader", () => {
  it("styles a loader on its own and inside a loading button", () => {
    assert.equal(render(createElement(Loader)).includes("ringLoader"), true);
    assert.equal(render(createElement(Button, { loading: true })).includes("ringLoader"), true);
  });

  it("leaves the oval empty, which the CSS selects on", () => {
    assert.match(render(createElement(Loader)), EMPTY_RING_RE);
  });
});
