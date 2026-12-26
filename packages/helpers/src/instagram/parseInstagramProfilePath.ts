const SINGLE_PATH_SEGMENT_RE = /^\/(?<segment>[^/]+)\/?$/u;

/** First path segments that are Instagram sections, not profiles. */
const RESERVED_SEGMENTS: ReadonlySet<string> = new Set([
  "accounts",
  "direct",
  "explore",
  "reels",
  "settings",
  "stories",
]);

/**
 * Returns the username of the profile an Instagram path points to, or `null`.
 * Only a path of exactly one segment is a profile (`/jane/`). Section paths such as `/explore/`
 * and deeper paths such as `/p/abc/` give `null`.
 *
 * @param pathname A URL path, for example `window.location.pathname`.
 */
export function parseInstagramProfilePath(pathname: string): string | null {
  const segment = pathname.match(SINGLE_PATH_SEGMENT_RE)?.groups?.["segment"];
  return segment && !RESERVED_SEGMENTS.has(segment) ? segment : null;
}
