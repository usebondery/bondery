import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SignInArt, type SignInArtName } from "#react/SignInArt.js";

const SRC_ATTRIBUTE_RE = /src="(?<src>[^"]*)"/u;

const names = readdirSync(new URL("../assets/sign-in/", import.meta.url)).map(
  (file) => file.replace(".svg", "") as SignInArtName,
);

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
});
