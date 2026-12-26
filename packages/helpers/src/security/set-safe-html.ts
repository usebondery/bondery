import DOMPurify from "dompurify";

/**
 * Element that can receive sanitized HTML. `setHTML` is the HTML Sanitizer API.
 * Safari and older Chromium/Firefox builds in the browserslist range do not
 * implement it, so the fallback sanitizes with DOMPurify.
 */
type SafeHtmlElement = {
  innerHTML: string;
  setHTML?: (html: string) => void;
};

function browserHasSetHtml(): boolean {
  const ctor = (globalThis as { Element?: { prototype: object } }).Element;
  return ctor !== undefined && "setHTML" in ctor.prototype;
}

function sanitizeHtml(dirty: string): string {
  const hostWindow = (globalThis as { window?: object }).window;
  const purify =
    hostWindow && typeof DOMPurify === "function"
      ? DOMPurify(hostWindow as Parameters<typeof DOMPurify>[0])
      : DOMPurify;
  return String(purify.sanitize(dirty, { USE_PROFILES: { html: true } }));
}

/**
 * Writes `dirty` into `el` as HTML after sanitizing it.
 *
 * When the browser implements `Element.setHTML`, that method sanitizes by
 * default. Otherwise DOMPurify reduces the string to the HTML profile, then
 * this function assigns the result. Callers never assign `innerHTML` themselves.
 *
 * @param el - Host element.
 * @param dirty - Untrusted HTML.
 */
function setSafeHtml(el: SafeHtmlElement, dirty: string): void {
  if (browserHasSetHtml() && typeof el.setHTML === "function") {
    el.setHTML(dirty);
    return;
  }
  const clean = sanitizeHtml(dirty);
  // biome-ignore lint/plugin: this is the single fallback sink, and DOMPurify already sanitized `clean`.
  el.innerHTML = clean;
}

export type { SafeHtmlElement };
export { setSafeHtml };
