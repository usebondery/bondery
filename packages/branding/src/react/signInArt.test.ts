import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SignInArt, type SignInArtApp, type SignInArtName } from "#react/SignInArt.js";

const SRC_ATTRIBUTE_RE = /src="(?<src>[^"]*)"/u;
const ALL_SRC_ATTRIBUTES_RE = /src="(?<src>[^"]*)"/gu;

const names = readdirSync(new URL("../assets/sign-in/", import.meta.url))
  // The empty tile that holds an app logo. It is never a drawing by itself.
  .filter((file) => file !== "connect-app.svg")
  .map((file) => file.replace(".svg", "") as SignInArtName);

const apps: SignInArtApp[] = [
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

  it("shows the logo of an app in the connect drawing only", () => {
    for (const app of apps) {
      const html = renderToStaticMarkup(
        createElement(SignInArt, { app, name: "connect", size: 96 }),
      );
      const sources = [...html.matchAll(ALL_SRC_ATTRIBUTES_RE)].map(
        (match) => match.groups?.["src"] ?? "",
      );

      assert.equal(sources.length, 2, app);
      assert.equal(
        sources.every((src) => existsSync(new URL(src))),
        true,
        app,
      );
    }

    const failed = renderToStaticMarkup(
      createElement(SignInArt, { app: "claude", name: "connect-failed", size: 96 }),
    );
    assert.equal(failed.includes("anthropic"), false);
  });
});
