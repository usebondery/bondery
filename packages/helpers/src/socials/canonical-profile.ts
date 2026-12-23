const HTTP_PROTOCOL_RE = /^https?:\/\//i;
const LINKEDIN_HOST_RE = /(^|\.)linkedin\.com$/i;
const INSTAGRAM_HOST_RE = /(^|\.)instagram\.com$/i;
const FACEBOOK_HOST_RE = /(^|\.)(facebook\.com|fb\.com)$/i;
const LINKEDIN_PERSON_PATH_RE = /\/in\/([^/?#]+)/i;
const LINKEDIN_NON_PERSON_PATH_RE = /\/(company|school|showcase|organization)\//i;
const INSTAGRAM_RESERVED_PATHS = new Set(["p", "reel", "reels", "stories", "explore", "accounts"]);
const FACEBOOK_RESERVED_PATHS = new Set(["pages", "groups", "events", "watch", "share"]);
const FACEBOOK_PEOPLE_PATH_RE = /^\/people\/[^/]+\/(\d+)\/?$/i;
const DIGITS_RE = /^\d+$/;
const LEADING_AT_RE = /^@+/;
const TRAILING_SLASH_RE = /\/+$/;

function decodePercent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function parseUrlLike(value: string): URL | null {
  let candidate: string | null = null;
  if (HTTP_PROTOCOL_RE.test(value)) {
    candidate = value;
  } else if (value.includes(".") && (value.includes("/") || value.includes("?"))) {
    candidate = `https://${value}`;
  }
  if (!candidate) {
    return null;
  }
  try {
    return new URL(candidate);
  } catch {
    return null;
  }
}

function stripLeadingAt(value: string): string {
  return value.replace(LEADING_AT_RE, "");
}

function finishLinkedInSlug(raw: string): string | null {
  const slug = decodePercent(raw)
    .normalize("NFC")
    .trim()
    .replace(TRAILING_SLASH_RE, "")
    .toLowerCase();
  if (!slug || slug.includes("/") || slug.includes(" ")) {
    return null;
  }
  return slug;
}

function canonicalLinkedInHandle(input: string): string | null {
  const decodedInput = decodePercent(input).normalize("NFC");
  if (LINKEDIN_NON_PERSON_PATH_RE.test(decodedInput)) {
    return null;
  }

  const parsed = parseUrlLike(decodedInput);
  if (parsed && LINKEDIN_HOST_RE.test(parsed.hostname)) {
    if (LINKEDIN_NON_PERSON_PATH_RE.test(parsed.pathname)) {
      return null;
    }
    const match = parsed.pathname.match(LINKEDIN_PERSON_PATH_RE);
    if (!match) {
      return null;
    }
    const [, slug] = match;
    if (!slug) {
      return null;
    }
    return finishLinkedInSlug(slug);
  }

  if (decodedInput.includes("/") || decodedInput.includes("linkedin.com")) {
    const match = decodedInput.match(LINKEDIN_PERSON_PATH_RE);
    if (!match) {
      return null;
    }
    const [, slug] = match;
    if (!slug) {
      return null;
    }
    return finishLinkedInSlug(slug);
  }

  return finishLinkedInSlug(stripLeadingAt(decodedInput));
}

function facebookHandleFromUrl(parsed: URL): string | null {
  const pathname = parsed.pathname.replace(TRAILING_SLASH_RE, "") || "/";
  const segments = pathname.split("/").filter(Boolean);
  const [firstSegment] = segments;
  const first = firstSegment?.toLowerCase() ?? "";

  if (first === "profile.php") {
    const id = parsed.searchParams.get("id")?.trim() ?? "";
    return DIGITS_RE.test(id) ? id : null;
  }

  const peopleMatch = pathname.match(FACEBOOK_PEOPLE_PATH_RE);
  if (peopleMatch?.[1]) {
    return peopleMatch[1];
  }

  if (!first || FACEBOOK_RESERVED_PATHS.has(first)) {
    return null;
  }

  const vanity = decodePercent(firstSegment ?? "")
    .normalize("NFC")
    .trim()
    .toLowerCase();
  if (!vanity || FACEBOOK_RESERVED_PATHS.has(vanity)) {
    return null;
  }
  return vanity;
}

function canonicalInstagramHandle(input: string): string | null {
  const decodedInput = decodePercent(input).normalize("NFC");
  const parsed = parseUrlLike(decodedInput);
  let username = stripLeadingAt(decodedInput);

  if (parsed && INSTAGRAM_HOST_RE.test(parsed.hostname)) {
    const [first] = parsed.pathname.split("/").filter(Boolean);
    if (!first) {
      return null;
    }
    username = decodePercent(first);
  } else if (decodedInput.includes("instagram.com")) {
    return null;
  }

  username = stripLeadingAt(username).normalize("NFC").trim().toLowerCase();
  if (!username || INSTAGRAM_RESERVED_PATHS.has(username) || username.includes("/")) {
    return null;
  }
  return username;
}

function canonicalFacebookHandle(input: string): string | null {
  const decodedInput = decodePercent(input).normalize("NFC");
  const parsed = parseUrlLike(decodedInput);

  if (parsed && FACEBOOK_HOST_RE.test(parsed.hostname)) {
    return facebookHandleFromUrl(parsed);
  }
  if (decodedInput.includes("facebook.com") || decodedInput.includes("fb.com")) {
    return null;
  }

  const vanity = stripLeadingAt(decodedInput).normalize("NFC").trim().toLowerCase();
  if (
    !vanity ||
    vanity.includes("/") ||
    FACEBOOK_RESERVED_PATHS.has(vanity) ||
    vanity === "profile.php"
  ) {
    return null;
  }
  return vanity;
}

export { canonicalFacebookHandle, canonicalInstagramHandle, canonicalLinkedInHandle };
