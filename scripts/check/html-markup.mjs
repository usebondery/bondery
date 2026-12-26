/**
 * Cheerio loaders for the HTML and XML that check scripts read.
 *
 * Check scripts must not match tags with a regular expression. A parser owns
 * end tags, quoted `>`, and character references.
 */

import * as cheerio from "cheerio";

/**
 * @param {string} html
 * @returns {cheerio.CheerioAPI}
 */
function loadHtml(html) {
  return cheerio.load(html);
}

/**
 * @param {string} xml
 * @returns {cheerio.CheerioAPI}
 */
function loadXml(xml) {
  return cheerio.load(xml, { xml: true });
}

export { loadHtml, loadXml };
