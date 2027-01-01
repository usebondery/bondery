import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ConnectAppLogo, type ConnectAppName } from "#react/ConnectAppLogo.js";
import { SignInArt, type SignInArtName } from "#react/SignInArt.js";

const SRC_ATTRIBUTE_RE = /src="(?<src>[^"]*)"/u;

const names = readdirSync(new URL("../assets/sign-in/", import.meta.url)).map(
  (file) => file.replace(".svg", "") as SignInArtName,
);

const apps: ConnectAppName[] = [
  "chatgpt",
  "claude",
  "cursor",
  "gemini",
  "grok",
  "hermes",
  "mistral",
  "perplexity",
  "vscode",
];

describe("sign-in art", () => {
  it("shows each drawing in the assets folder as decoration", () => {
    for (const name of names) {
      const html = renderToStaticMarkup(createElement(SignInArt, { name, size: 96 }));
      const src = SRC_ATTRIBUTE_RE.exec(html)?.groups?.["src"] ?? "";

      assert.equal(src.endsWith(`/sign-in/${name}.svg`), true, name);
      assert.equal(existsSync(new URL(src)), true, name);
      assert.equal(html.includes('alt=""'), true);
    }
  });

  it("draws a moving drawing on the tile in place of the file", () => {
    const moving = createElement("svg", { "data-moving": true });
    const html = renderToStaticMarkup(createElement(SignInArt, { name: "mail", size: 96 }, moving));

    assert.equal(html.includes('<svg data-moving="true">'), true);
    assert.equal(html.includes("<img"), false);
  });

  it("has the logo of each app that can connect", () => {
    for (const app of apps) {
      const html = renderToStaticMarkup(createElement(ConnectAppLogo, { app }));
      const src = SRC_ATTRIBUTE_RE.exec(html)?.groups?.["src"] ?? "";

      assert.equal(existsSync(new URL(src)), true, app);
      assert.equal(html.includes('alt=""'), true);
    }
  });
});
