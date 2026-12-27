const WHITESPACE_RE = /\s/u;

/**
 * True when the value has the shape of an email address: one `@`, a dotted domain, no spaces.
 * It does not prove the mailbox exists. Imports use it to drop cells that are not addresses.
 */
export function looksLikeEmail(value: string): boolean {
  const at = value.indexOf("@");
  if (at < 1 || at !== value.lastIndexOf("@") || WHITESPACE_RE.test(value)) {
    return false;
  }
  const domain = value.slice(at + 1);
  // The dot needs text on both sides, so the search skips the first character.
  const dot = domain.indexOf(".", 1);
  return dot !== -1 && dot < domain.length - 1;
}
