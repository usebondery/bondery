const HEADLINE_SEPARATOR_RE = /\s@/u;
const LINE_BREAK_RE = /[\r\n]+/gu;

/** Trimmed text on one line. An absent value gives an empty text. */
function cleanLine(value: string | null | undefined): string {
  return (value ?? "").replace(LINE_BREAK_RE, " ").trim();
}

/**
 * Position of the `@` that starts the organization, or -1. It is the first `@` after a space, or
 * an `@` at the start of the text. An `@` at the end has no organization after it.
 */
function organizationMarkIndex(text: string): number {
  const separator = text.search(HEADLINE_SEPARATOR_RE);
  if (separator !== -1 && separator + 1 < text.length - 1) {
    return separator + 1;
  }
  return text.startsWith("@") && text.length > 1 ? 0 : -1;
}

/**
 * Splits a headline into title and organization. "Title @ Org" and "Title @Org" give the same
 * result. Any other headline is a title.
 */
function splitHeadline(headline: string | null): {
  org: string | null;
  title: string | null;
} {
  const text = cleanLine(headline);
  if (!text) {
    return { org: null, title: null };
  }
  const mark = organizationMarkIndex(text);
  if (mark === -1) {
    return { org: null, title: text };
  }
  return { org: text.slice(mark + 1).trim() || null, title: text.slice(0, mark).trim() || null };
}

/** Joins title and organization into the headline form "Title @Org". */
function joinHeadline(title: string | null, org: string | null): string | null {
  const titleText = cleanLine(title);
  const orgText = cleanLine(org);
  const joined = orgText ? `${titleText} @${orgText}`.trim() : titleText;
  return joined || null;
}

export { cleanLine, joinHeadline, splitHeadline };
