import { canonicalLinkedInHandle } from "#socials/canonical-profile.js";

const LINKEDIN_IN_PATH_RE = /\/in\/([^/]+)/i;

function linkedInCanonical(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  return canonicalLinkedInHandle(trimmed);
}

/** Canonical LinkedIn vanity, or the NFC-decoded input when the value is not a person handle. */
export function normalizeLinkedInVanityHandle(value: string): string {
  return linkedInCanonical(value) ?? value.trim().normalize("NFC");
}

export function linkedInHandlesMatch(left: string, right: string): boolean {
  const leftHandle = linkedInCanonical(left);
  const rightHandle = linkedInCanonical(right);
  return leftHandle !== null && leftHandle === rightHandle;
}

export function linkedInProfileUrl(handle: string): string {
  const vanity = linkedInCanonical(handle) ?? handle.trim();
  return `https://www.linkedin.com/in/${encodeURIComponent(vanity)}/`;
}

export function getLinkedInUsernameFromPathname(pathname: string): string | null {
  const match = pathname.match(LINKEDIN_IN_PATH_RE);
  if (!match?.[1]) {
    return null;
  }
  return linkedInCanonical(match[1]);
}
