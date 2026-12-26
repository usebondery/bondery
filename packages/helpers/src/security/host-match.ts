const URL_SCHEME_RE = /^[a-z][a-z\d+.-]*:\/\//iu;

/**
 * True when `hostname` is `domain` or a subdomain of it.
 *
 * Never test a host with `includes` or an open-ended pattern: `linkedin.com.example.net` and
 * `notlinkedin.com` both contain `linkedin.com`, and anyone can register them.
 */
export function isHostOrSubdomain(hostname: string, domain: string): boolean {
  const host = hostname.toLowerCase();
  const expected = domain.toLowerCase();
  return host === expected || host.endsWith(`.${expected}`);
}

/**
 * True when `value` is a web address on one of `domains` or on a subdomain of one.
 *
 * A value without a scheme (`linkedin.com/in/ada`) is read as `https`. A scheme other than http or
 * https is refused, and so is an address with a user name, because `linkedin.com@example.net`
 * opens `example.net`.
 */
export function isUrlOnDomain(value: string, ...domains: readonly string[]): boolean {
  const trimmed = value.trim();
  let url: URL;
  try {
    url = new URL(URL_SCHEME_RE.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return false;
  }
  if (url.username || url.password) {
    return false;
  }
  return domains.some((domain) => isHostOrSubdomain(url.hostname, domain));
}
