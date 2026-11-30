import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { MantineProvider, TextInput } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { bonderyTheme } from "./theme.js";

function render(props: Record<string, unknown>): string {
  return renderToStaticMarkup(
    createElement(
      MantineProvider,
      { theme: bonderyTheme },
      createElement(TextInput, { description: "Helper text", label: "Name", ...props }),
    ),
  );
}

describe("input description", () => {
  it("sits below the field", () => {
    const html = render({});

    assert.equal(html.indexOf("<input") < html.indexOf("Helper text"), true);
  });

  it("carries the class the stylesheet hides on error and on success", () => {
    const html = render({});

    assert.equal(html.includes("inputDescription"), true);
  });

  it("marks the wrapper when the field shows an error, so the description gives way", () => {
    const html = render({ error: "Required" });

    assert.equal(html.includes("data-error"), true);
    assert.equal(html.includes("Required"), true);
  });

  it("hides the description in the stylesheet while the wrapper shows an error or a success", () => {
    const css = readFileSync(new URL("./inputWrapper.css", import.meta.url), "utf8");

    assert.equal(css.includes("[data-error] > .inputDescription"), true);
    assert.equal(css.includes("[data-success] > .inputDescription"), true);
  });
});
