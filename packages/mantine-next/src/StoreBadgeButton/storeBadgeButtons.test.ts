import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { STORE_BADGES } from "@bondery/branding";
import { MantineProvider } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { badgeWidth } from "#StoreBadgeButton/badgeWidth.js";
import { FDroidButton } from "#StoreBadgeButton/FDroidButton.js";
import { GooglePlayButton } from "#StoreBadgeButton/GooglePlayButton.js";

const PLAY_URL = "https://play.google.com/store/apps/details?id=at.bitfire.davdroid";

function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(createElement(MantineProvider, null, element));
}

describe("badgeWidth", () => {
  it("keeps the artwork's proportions", () => {
    assert.equal(badgeWidth(40, { height: 20, width: 60 }), 120);
    assert.equal(badgeWidth(44, STORE_BADGES["google-play"]), 149);
  });
});

describe("store badge buttons", () => {
  it("render the store artwork as a link that opens in a new tab", () => {
    const html = render(createElement(GooglePlayButton, { href: PLAY_URL }));

    assert.equal(html.includes(`href="${PLAY_URL}"`), true);
    assert.equal(html.includes('target="_blank"'), true);
    assert.equal(html.includes('rel="noopener noreferrer"'), true);
    assert.equal(html.includes("data:image/svg+xml;base64,"), true);
    assert.equal(html.includes('alt="Get it on Google Play"'), true);
    assert.equal(html.includes("button-scale-effect"), true);
  });

  it("use the same press feel and a named image for F-Droid", () => {
    const html = render(createElement(FDroidButton, { href: "https://f-droid.org/packages/x" }));

    assert.equal(html.includes('alt="Get it on F-Droid"'), true);
    assert.equal(html.includes("button-scale-effect"), true);
  });

  it("accept a translated label", () => {
    const html = render(
      createElement(FDroidButton, { href: "https://f-droid.org", label: "Stáhnout" }),
    );

    assert.equal(html.includes('alt="Stáhnout"'), true);
  });
});
