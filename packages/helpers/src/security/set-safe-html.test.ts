import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { JSDOM } from "jsdom";
import { setSafeHtml } from "#security/set-safe-html.js";

const SCRIPT_RE = /<script/iu;
const SAFE_RE = /Safe/u;

function installDom(withSetHtml: boolean): JSDOM {
  const dom = new JSDOM("<!DOCTYPE html><html><body></body></html>");
  const { window } = dom;
  Object.defineProperty(globalThis, "window", { configurable: true, value: window });
  Object.defineProperty(globalThis, "document", { configurable: true, value: window.document });
  Object.defineProperty(globalThis, "Element", { configurable: true, value: window.Element });
  Object.defineProperty(globalThis, "Node", { configurable: true, value: window.Node });
  if (withSetHtml) {
    Object.defineProperty(window.Element.prototype, "setHTML", {
      configurable: true,
      value(
        this: { setAttribute: (name: string, value: string) => void; textContent: string | null },
        html: string,
      ) {
        this.setAttribute("data-sethtml", "1");
        this.textContent = html.includes("<script") ? "sanitized" : "Hello";
      },
    });
  } else if ("setHTML" in window.Element.prototype) {
    Reflect.deleteProperty(window.Element.prototype, "setHTML");
  }
  return dom;
}

describe("setSafeHtml", () => {
  it("calls setHTML when the browser implements it", () => {
    const dom = installDom(true);
    const el = dom.window.document.createElement("div");
    setSafeHtml(el, "<p>Hello</p>");
    assert.equal(el.getAttribute("data-sethtml"), "1");
  });

  it("sanitizes with DOMPurify and writes the fallback when setHTML is missing", () => {
    const dom = installDom(false);
    const el = dom.window.document.createElement("div");
    setSafeHtml(el, "<p>Safe</p><script>alert(1)</script><img src=x onerror=alert(1)>");
    assert.equal(el.querySelector("script"), null);
    assert.equal(el.querySelector("img")?.getAttribute("onerror"), null);
    assert.match(el.innerHTML, SAFE_RE);
    assert.doesNotMatch(el.innerHTML, SCRIPT_RE);
  });
});
