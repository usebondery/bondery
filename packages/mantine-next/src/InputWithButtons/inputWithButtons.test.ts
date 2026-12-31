import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MantineProvider } from "@mantine/core";
import { IconCopy, IconEye, IconUser } from "@tabler/icons-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buttonSectionWidth, inputButtonSize } from "#InputWithButtons/buttonSizing.js";
import { InputWithButtons } from "#InputWithButtons/InputWithButtons.js";

function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(createElement(MantineProvider, null, element));
}

function noop(): void {
  // A button handler that the render tests never call.
}

describe("input button sizing", () => {
  it("matches the action icon size to the input size", () => {
    assert.equal(inputButtonSize("sm"), "input-sm");
    assert.equal(inputButtonSize("md"), "input-md");
  });

  it("sizes the right section as one input height per button", () => {
    assert.equal(buttonSectionWidth(1), "calc(var(--input-button-size, var(--input-height)) * 1)");
    assert.equal(buttonSectionWidth(2), "calc(var(--input-button-size, var(--input-height)) * 2)");
    assert.equal(buttonSectionWidth(0), undefined);
  });
});

describe("input with buttons", () => {
  const buttons = [
    { icon: createElement(IconEye), id: "reveal", label: "Show", onClick: noop },
    { icon: createElement(IconCopy), id: "copy", label: "Copy", onClick: noop },
  ];

  it("renders the left icon, the label and one named button per action", () => {
    const html = render(
      createElement(InputWithButtons, {
        buttons,
        label: "Username",
        leftSection: createElement(IconUser),
        value: "abc",
      }),
    );

    assert.equal(html.includes("Username"), true);
    assert.equal(html.includes('aria-label="Show"'), true);
    assert.equal(html.includes('aria-label="Copy"'), true);
    assert.equal(html.match(/inputButton /gu)?.length, 2);
    assert.equal(html.includes("tabler-icon-user"), true);
  });

  it("marks a pressed toggle", () => {
    const html = render(
      createElement(InputWithButtons, {
        buttons: [{ ...buttons[0], isPressed: true }],
        leftSection: createElement(IconUser),
      }),
    );

    assert.equal(html.includes('aria-pressed="true"'), true);
  });

  it("renders an input without buttons", () => {
    const html = render(
      createElement(InputWithButtons, { buttons: [], leftSection: createElement(IconUser) }),
    );

    assert.equal(html.includes("inputButton"), false);
  });
});
