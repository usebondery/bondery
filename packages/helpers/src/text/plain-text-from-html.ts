import * as cheerio from "cheerio";

/**
 * Visible text of an HTML fragment. Tags drop out. Character references decode
 * once, the same way a browser reads them.
 *
 * @param html - Markup, or plain text that may contain `<`.
 * @returns Text with no tags.
 */
export function plainTextFromHtml(html: string): string {
  if (!html.includes("<")) {
    return html;
  }
  const $ = cheerio.load(html, undefined, false);
  return $.root().text();
}
