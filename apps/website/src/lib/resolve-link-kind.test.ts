import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveLinkKind } from "./resolve-link-kind";

describe("resolveLinkKind", () => {
  it("treats every scheme other than http and https as special", () => {
    for (const href of [
      "",
      "mailto:ada@example.com",
      "tel:+420777777777",
      "javascript:alert(1)",
      " JavaScript:alert(1)",
      "java\nscript:alert(1)",
      "data:text/html,x",
      "vbscript:x",
    ]) {
      assert.equal(resolveLinkKind(href), "special", JSON.stringify(href));
    }
  });

  it("separates the own site from other sites", () => {
    for (const href of ["/docs", "#faq", "pricing", "https://docs.usebondery.com/x"]) {
      assert.equal(resolveLinkKind(href), "internal", href);
    }
    assert.equal(resolveLinkKind("https://usebondery.com.example.com"), "external");
  });
});
