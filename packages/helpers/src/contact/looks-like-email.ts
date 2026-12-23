const EMAIL_LIKE_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

/**
 * True when the value has the shape of an email address: one `@`, a dotted domain, no spaces.
 * It does not prove the mailbox exists. Imports use it to drop cells that are not addresses.
 */
export function looksLikeEmail(value: string): boolean {
  return EMAIL_LIKE_PATTERN.test(value);
}
