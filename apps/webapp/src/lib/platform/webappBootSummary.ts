const GIT_SHORT_SHA_LENGTH = 7;

/**
 * Lines for the webapp boot summary box (no I/O, safe for unit tests).
 */
export function buildWebappBootSummary(
  boundOrigin: string | undefined,
  publicUrl: string,
  apiBaseUrl: string,
  caFile: string | null,
  gitSha: string | undefined,
): string[] {
  const lines: string[] = [];

  if (boundOrigin) {
    lines.push(`URL: ${boundOrigin}`);
  }

  if (publicUrl && (!boundOrigin || publicUrl !== boundOrigin)) {
    lines.push(`Public URL: ${publicUrl}`);
  }

  lines.push(`API: ${apiBaseUrl}`);

  if (caFile) {
    lines.push(`API TLS: ${caFile}`);
  }

  if (gitSha) {
    lines.push(`Git: ${gitSha.slice(0, GIT_SHORT_SHA_LENGTH)}`);
  }

  return lines;
}
