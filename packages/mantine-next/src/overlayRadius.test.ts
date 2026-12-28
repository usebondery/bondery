import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Drawer, MantineProvider, Modal } from "@mantine/core";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { bonderyTheme } from "#theme.js";

const PANEL_RADIUS = "--paper-radius:var(--mantine-radius-lg)";

function onClose(): void {
  // The test never closes the overlay.
}

function render(overlay: ReactElement): string {
  return renderToStaticMarkup(createElement(MantineProvider, { theme: bonderyTheme }, overlay));
}

describe("overlay radius", () => {
  it("rounds a modal panel from the theme", () => {
    const html = render(createElement(Modal, { onClose, opened: true, withinPortal: false }));

    assert.equal(html.includes(PANEL_RADIUS), true);
  });

  it("rounds a drawer panel from the theme", () => {
    const html = render(
      createElement(
        Drawer.Root,
        { onClose, opened: true, withinPortal: false },
        createElement(Drawer.Content),
      ),
    );

    assert.equal(html.includes(PANEL_RADIUS), true);
  });
});
