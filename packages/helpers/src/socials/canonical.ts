import { normalizePhoneSocialStorage } from "#phone/phone-normalize.js";
import {
  canonicalFacebookHandle,
  canonicalInstagramHandle,
  canonicalLinkedInHandle,
} from "#socials/canonical-profile.js";
import { normalizeWebsiteUrl } from "#socials/normalize-website-url.js";

const WHATSAPP_URL_RE =
  /(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com\/send\?phone=)\/?(?<phone>[\d]+)/iu;

type CanonicalSocialHandleOptionsFields = {
  defaultCountry?: string | null;
  dialCode?: string;
};

function canonicalPhoneHandle(
  platform: "whatsapp" | "signal",
  input: string,
  options?: CanonicalSocialHandleOptionsFields,
): string | null {
  if (platform === "whatsapp") {
    const fromUrl = input.match(WHATSAPP_URL_RE)?.groups?.["phone"];
    if (fromUrl) {
      const stored = normalizePhoneSocialStorage(`+${fromUrl}`, options);
      return stored.length > 0 ? stored : null;
    }
  }
  const stored = normalizePhoneSocialStorage(input, options);
  return stored.length > 0 ? stored : null;
}

export type CanonicalSocialHandleOptions = CanonicalSocialHandleOptionsFields;

/**
 * Canonical stored form of a social handle.
 * Returns null when the input is not a valid value for that platform.
 */
export function canonicalSocialHandle(
  platform: string,
  input: string,
  options?: CanonicalSocialHandleOptions,
): string | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }

  if (platform === "linkedin") {
    return canonicalLinkedInHandle(trimmed);
  }
  if (platform === "instagram") {
    return canonicalInstagramHandle(trimmed);
  }
  if (platform === "facebook") {
    return canonicalFacebookHandle(trimmed);
  }
  if (platform === "whatsapp" || platform === "signal") {
    return canonicalPhoneHandle(platform, trimmed, options);
  }
  if (platform === "website") {
    const website = normalizeWebsiteUrl(trimmed);
    return website && website.length > 0 ? website : null;
  }

  return trimmed;
}
