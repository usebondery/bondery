const LEADING_SLASH = /^\//u;

/** First segments of the pages that stay English and have no locale URL prefix. */
export const ENGLISH_ONLY_SEGMENTS = /^(?:docs|blog|privacy|terms|security|about)(?:\/|$)/u;

/** Internal marketing paths whose content stays English (no locale URL prefix). */
export function isEnglishOnlyInternalPath(internalPath: string): boolean {
  const rest = internalPath.replace(LEADING_SLASH, "");
  if (!rest || rest === "contact") {
    return false;
  }
  return ENGLISH_ONLY_SEGMENTS.test(rest);
}
