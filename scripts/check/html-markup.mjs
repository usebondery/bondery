/**
 * Small readers for HTML and XML text that the smoke script shares: entity decoding and the
 * attributes of a start tag.
 */

const AMP_ENTITY_RE = /&amp;/gu;
const LT_ENTITY_RE = /&lt;/gu;
const GT_ENTITY_RE = /&gt;/gu;
const QUOT_ENTITY_RE = /&quot;/gu;
const APOS_ENTITY_RE = /&apos;/gu;
const ATTRIBUTE_RE =
  /(?<name>[^\s"'<>/=]+)(?:\s*=\s*(?:"(?<double>[^"]*)"|'(?<single>[^']*)'|(?<bare>[^\s"'=<>`]+)))?/gu;

/**
 * @param {string} text
 * @returns {string} The five predefined XML entities decoded. `&amp;` goes last so `&amp;lt;`
 *   stays the text `&lt;`.
 */
function decodeXmlEntities(text) {
  return text
    .replace(LT_ENTITY_RE, "<")
    .replace(GT_ENTITY_RE, ">")
    .replace(QUOT_ENTITY_RE, '"')
    .replace(APOS_ENTITY_RE, "'")
    .replace(AMP_ENTITY_RE, "&");
}

/**
 * Attributes of a start tag, by lowercase name. A bare attribute has the value "".
 *
 * @param {string} attributes Text between `<script` and `>`.
 * @returns {Map<string, string>}
 */
function parseAttributes(attributes) {
  const parsed = new Map();
  for (const match of attributes.matchAll(ATTRIBUTE_RE)) {
    const { name, double, single, bare } = match.groups ?? {};
    parsed.set((name ?? "").toLowerCase(), double ?? single ?? bare ?? "");
  }
  return parsed;
}

export { decodeXmlEntities, parseAttributes };
