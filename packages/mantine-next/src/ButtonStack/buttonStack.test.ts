import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MantineProvider } from "@mantine/core";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ButtonStack } from "#ButtonStack/ButtonStack.js";
import { StackButton } from "#ButtonStack/StackButton.js";

function render(element: ReactElement): string {
  return renderToStaticMarkup(createElement(MantineProvider, null, element));
}

const icon = createElement("svg", { "data-testid": "mail-icon" });

describe("button stack", () => {
  it("aligns to the start unless the caller centers it", () => {
    assert.equal(render(createElement(ButtonStack)).includes('data-align="start"'), true);
    assert.equal(
      render(createElement(ButtonStack, { align: "center" })).includes('data-align="center"'),
      true,
    );
  });
});

describe("button stack as a phone footer", () => {
  it("uses the footer rules of a sheet only when asked", () => {
    assert.equal(render(createElement(ButtonStack)).includes("modalFooter"), false);
    assert.equal(
      render(createElement(ButtonStack, { isPhoneFooter: true })).includes("modalFooter"),
      true,
    );
  });
});

describe("stack button", () => {
  it("is a large full-width button with its badge inside", () => {
    const html = render(
      createElement(StackButton, { badge: "Last used", badgeTestId: "last-used", icon }, "Email"),
    );

    assert.equal(html.includes('data-size="lg"'), true);
    assert.equal(html.includes('data-block="true"'), true);
    assert.equal(html.includes('data-testid="last-used">Last used</span>'), true);
    assert.equal(html.indexOf("Last used") < html.indexOf("</button>"), true);
  });

  it("marks a label without an icon, so CSS centers it", () => {
    const html = render(createElement(StackButton, null, "Cancel"));

    assert.equal(html.includes('data-plain="true"'), true);
    assert.equal(html.includes('class="stackButtonIcon"'), false);
  });

  it("swaps the icon for a loader while busy, and does not disable the button", () => {
    const html = render(
      createElement(StackButton, { icon, isLoading: true, loadingLabel: "Sending" }, "Email"),
    );

    assert.equal(html.includes('aria-busy="true"'), true);
    assert.equal(html.includes("mantine-Loader-root"), true);
    assert.equal(html.includes("mail-icon"), false);
    assert.equal(html.includes("Sending"), true);
    assert.equal(html.includes(' disabled=""'), false);
    assert.equal(html.includes("data-disabled"), false);
  });

  it("works as a link", () => {
    const html = render(createElement(StackButton<"a">, { component: "a", href: "/x" }, "Go"));

    assert.equal(html.startsWith("<a") || html.includes("<a "), true);
    assert.equal(html.includes('href="/x"'), true);
  });
});
