const NON_ASCII_OR_QUOTED = /[^\x20-\x7E]|["\\%]/gu;
const RFC_5987_RESERVED = /['()*]/gu;

/**
 * `Content-Disposition` for a download (RFC 6266). A header holds only Latin-1, so a name such as
 * "Čapek" goes in `filename*`, and `filename` holds an ASCII copy for old clients.
 */
export function attachmentDisposition(filename: string): string {
  const fallback = filename.replace(NON_ASCII_OR_QUOTED, "_");
  const encoded = encodeURIComponent(filename).replace(
    RFC_5987_RESERVED,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
