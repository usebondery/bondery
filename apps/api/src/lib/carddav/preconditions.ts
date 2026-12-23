/** RFC 9110 conditional request headers for CardDAV PUT and DELETE. */

const ETAG_SEPARATOR = ",";
const WEAK_PREFIX = "W/";
const WILDCARD = "*";

function headerTags(header: string): string[] {
  return header
    .split(ETAG_SEPARATOR)
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function stripWeak(tag: string): string {
  return tag.startsWith(WEAK_PREFIX) ? tag.slice(WEAK_PREFIX.length) : tag;
}

/**
 * True when `If-Match` names `etag`, or is `*`. Comparison is strong, so a weak validator
 * (`W/"..."`) never matches.
 */
function ifMatchAccepts(header: string | null, etag: string): boolean {
  if (header === null) {
    return false;
  }
  return headerTags(header).some((tag) => tag === WILDCARD || tag === etag);
}

/**
 * True when `If-None-Match` names `etag`, or is `*`. Comparison is weak (RFC 9110 section
 * 13.1.2), so a `W/` prefix on either side does not matter.
 */
function ifNoneMatchMatches(header: string | null, etag: string): boolean {
  if (header === null) {
    return false;
  }
  const current = stripWeak(etag);
  return headerTags(header).some((tag) => tag === WILDCARD || stripWeak(tag) === current);
}

export { ifMatchAccepts, ifNoneMatchMatches };
