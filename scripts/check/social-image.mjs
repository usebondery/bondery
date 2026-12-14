/**
 * What the smoke script requires of a page's social preview: its tags and its image.
 *
 * Why: a page `openGraph` object replaces the one of the root layout, so a page can lose its
 * `og:image` with no build error. Only the HTML a crawler reads shows it.
 */

import { decodeXmlEntities, parseAttributes } from "./html-markup.mjs";
import { readWebpSize } from "./webp-size.mjs";

const META_TAG_RE = /<meta\b(?<attributes>(?:[^>"']|"[^"]*"|'[^']*')*)>/giu;

/** What every social preview image must be: the Open Graph and X large-card canvas, as WebP. */
const SOCIAL_IMAGE = { contentType: "image/webp", height: 630, width: 1200 };
const SOCIAL_CARD = "summary_large_image";

/**
 * @typedef {object} SocialTags
 * @property {string[]} ogImages Every `og:image` content, in document order.
 * @property {string[]} twitterImages Every `twitter:image` content.
 * @property {string[]} twitterCards Every `twitter:card` content.
 */

/**
 * The social preview tags of an HTML page. A tag is read from `property` or `name`, as Open Graph
 * and X write them differently, and its `content` has HTML entities decoded.
 *
 * @param {string} html
 * @returns {SocialTags}
 */
function parseSocialTags(html) {
  /** @type {SocialTags} */
  const tags = { ogImages: [], twitterCards: [], twitterImages: [] };
  for (const match of html.matchAll(META_TAG_RE)) {
    const attributes = parseAttributes(match.groups?.attributes ?? "");
    const key = (attributes.get("property") ?? attributes.get("name") ?? "").toLowerCase();
    const content = decodeXmlEntities(attributes.get("content") ?? "");
    if (key === "og:image") {
      tags.ogImages.push(content);
    } else if (key === "twitter:image") {
      tags.twitterImages.push(content);
    } else if (key === "twitter:card") {
      tags.twitterCards.push(content);
    }
  }
  return tags;
}

/**
 * Why the social tags of a page are wrong, one line each. Empty when they are right.
 *
 * X reads `twitter:image` and falls back to `og:image`, so a page may omit `twitter:image`. It may
 * not name a different one: the two previews would differ.
 *
 * @param {string} pageUrl
 * @param {SocialTags} tags
 * @returns {string[]}
 */
function describeSocialTagFailures(pageUrl, { ogImages, twitterCards, twitterImages }) {
  const where = `${pageUrl} (social tags)`;
  /** @type {string[]} */
  const failures = [];
  if (ogImages.length !== 1) {
    const detail =
      ogImages.length === 0
        ? ". A page openGraph object replaces the one of the root layout, so a page that sets its own needs an opengraph-image file in its segment"
        : `: ${ogImages.join(", ")}`;
    failures.push(`${where}: expected exactly one og:image, found ${ogImages.length}${detail}.`);
  }
  if (twitterCards.length !== 1 || twitterCards[0] !== SOCIAL_CARD) {
    const found = twitterCards.length === 0 ? "missing" : `"${twitterCards.join('", "')}"`;
    failures.push(`${where}: twitter:card is ${found}, expected exactly one "${SOCIAL_CARD}".`);
  }
  const [ogImage] = ogImages;
  if (ogImage !== undefined && twitterImages.some((image) => image !== ogImage)) {
    failures.push(
      `${where}: twitter:image ${twitterImages.join(", ")} differs from og:image ${ogImage}.`,
    );
  }
  return failures;
}

/**
 * Why a fetched social image is wrong beyond its status and type: its canvas size.
 *
 * @param {string} where URL and label of the image, for the message.
 * @param {Uint8Array} bytes Body of the image response.
 * @returns {string | null}
 */
function describeImageSizeFailure(where, bytes) {
  const size = readWebpSize(bytes);
  if (!size) {
    return `${where}: the body is not a WebP file (${bytes.length} bytes).`;
  }
  if (size.width !== SOCIAL_IMAGE.width || size.height !== SOCIAL_IMAGE.height) {
    return `${where}: image is ${size.width}x${size.height}, expected ${SOCIAL_IMAGE.width}x${SOCIAL_IMAGE.height}.`;
  }
  return null;
}

export { describeImageSizeFailure, describeSocialTagFailures, parseSocialTags, SOCIAL_IMAGE };
