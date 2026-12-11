const ENGLISH_ONLY_SEGMENTS = /^(?:docs|blog|privacy|terms|security|about)(?:\/|$)/u;
const LEADING_SLASH = /^\//u;

/** Internal marketing paths whose content stays English (no locale URL prefix). */
export function isEnglishOnlyInternalPath(internalPath: string): boolean {
  const rest = internalPath.replace(LEADING_SLASH, "");
  if (!rest || rest === "contact") {
    return false;
  }
  return ENGLISH_ONLY_SEGMENTS.test(rest);
}
