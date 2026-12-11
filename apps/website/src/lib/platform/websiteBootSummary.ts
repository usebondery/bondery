const GIT_SHORT_SHA_LENGTH = 7;

function hasText(value: string | undefined): value is string {
  return value !== undefined && value.length > 0;
}

/**
 * Summary lines for the website boot box.
 * Skip an empty bound origin. Skip a public URL that matches the bound origin.
 * Skip an empty git SHA. Git uses the first 7 characters.
 */
export function buildWebsiteBootSummary(
  boundOrigin: string | undefined,
  publicUrl: string | undefined,
  gitSha: string | undefined,
): string[] {
  const lines: string[] = [];
  if (hasText(boundOrigin)) {
    lines.push(`URL: ${boundOrigin}`);
  }
  if (hasText(publicUrl) && publicUrl !== boundOrigin) {
    lines.push(`Public URL: ${publicUrl}`);
  }
  if (hasText(gitSha)) {
    lines.push(`Git: ${gitSha.slice(0, GIT_SHORT_SHA_LENGTH)}`);
  }
  return lines;
}
