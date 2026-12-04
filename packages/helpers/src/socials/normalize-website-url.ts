const HTTPS_RE = /^https?:\/\//iu;
const MIN_TOP_LEVEL_LABEL_LENGTH = 2;
const IPV4_HOST_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/u;

/**
 * True when the host is a dotted name with no empty label and a top-level label of at least two
 * characters. `web.` (trailing dot), `.com`, `a..b` and `site.x` fail. `xn--` punycode labels pass.
 * An IPv4 address passes whole, because its last part is a number of one to three digits, not a
 * top-level label. `new URL` already rejects an octet above 255.
 */
function hasValidHostLabels(hostname: string): boolean {
  if (IPV4_HOST_RE.test(hostname)) {
    return true;
  }

  const labels = hostname.split(".");
  const topLevelLabel = labels.at(-1) ?? "";

  return (
    labels.length > 1 &&
    labels.every((label) => label.length > 0) &&
    topLevelLabel.length >= MIN_TOP_LEVEL_LABEL_LENGTH
  );
}

/**
 * Normalizes a website URL for storage and linking.
 * Returns empty string when cleared, null when invalid.
 */
export function normalizeWebsiteUrl(value: string): string | null {
  const trimmedValue = value.trim();

  if (!trimmedValue) {
    return "";
  }

  const candidate = HTTPS_RE.test(trimmedValue) ? trimmedValue : `https://${trimmedValue}`;

  try {
    const parsedUrl = new URL(candidate);
    const isHttpProtocol = parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:";

    if (!isHttpProtocol || !hasValidHostLabels(parsedUrl.hostname)) {
      return null;
    }

    return parsedUrl.toString();
  } catch {
    return null;
  }
}
