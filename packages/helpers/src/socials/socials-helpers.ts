import { SOCIAL_PLATFORM_URL_DETAILS } from "#globals/social-platform-urls.js";
import { combinePhoneNumber, normalizePhoneSocialStorage } from "#phone/index.js";
import { canonicalSocialHandle } from "#socials/canonical.js";
import { normalizeWebsiteUrl } from "#socials/normalize-website-url.js";

const FACEBOOK_NUMERIC_ID_RE = /^\d+$/u;

function escapeRegexValue(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}
export interface SocialPlatformConfig {
  baseUrl: string;
  name: string;
  urlPattern: RegExp;
}

export const socialPlatforms: Record<string, SocialPlatformConfig> = {
  facebook: {
    baseUrl: SOCIAL_PLATFORM_URL_DETAILS.facebook.profileBaseUrl,
    name: "Facebook",
    urlPattern: new RegExp(
      `(?:https?:\\/\\/)?(?:www\\.)?${escapeRegexValue(SOCIAL_PLATFORM_URL_DETAILS.facebook.domain)}\\/([^\\/\\?]+)`,
      "iu",
    ),
  },
  instagram: {
    baseUrl: SOCIAL_PLATFORM_URL_DETAILS.instagram.profileBaseUrl,
    name: "Instagram",
    urlPattern: new RegExp(
      `(?:https?:\\/\\/)?(?:www\\.)?${escapeRegexValue(SOCIAL_PLATFORM_URL_DETAILS.instagram.domain)}\\/([^\\/\\?]+)`,
      "iu",
    ),
  },
  linkedin: {
    baseUrl: SOCIAL_PLATFORM_URL_DETAILS.linkedin.profileBaseUrl,
    name: "LinkedIn",
    urlPattern: new RegExp(
      `(?:https?:\\/\\/)?(?:www\\.)?${escapeRegexValue(SOCIAL_PLATFORM_URL_DETAILS.linkedin.domain)}\\/in\\/([^\\/\\?]+)`,
      "iu",
    ),
  },
  whatsapp: {
    baseUrl: SOCIAL_PLATFORM_URL_DETAILS.whatsapp.deepLinkBaseUrl,
    name: "WhatsApp",
    urlPattern: /(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com\/send\?phone=)\/?(?<group1>[\d]+)/iu,
  },
};

export type ContactSocialFieldKey =
  | "linkedin"
  | "instagram"
  | "facebook"
  | "website"
  | "whatsapp"
  | "signal";

export const CONTACT_SOCIAL_FIELD_KEYS: readonly [
  "linkedin",
  "instagram",
  "facebook",
  "whatsapp",
  "signal",
  "website",
] = ["linkedin", "instagram", "facebook", "whatsapp", "signal", "website"];

/**
 * Extracts username from a social media URL.
 */
export function extractUsername(platform: string, input: string): string {
  if (!input) {
    return "";
  }

  return canonicalSocialHandle(platform, input) ?? "";
}

/**
 * Creates a full URL from a stored social handle.
 */
export function createSocialUrl(platform: string, username: string): string {
  if (!username) {
    return "";
  }

  const canonical = canonicalSocialHandle(platform, username) ?? username;

  if (platform === "website") {
    if (canonical.startsWith("http://") || canonical.startsWith("https://")) {
      return canonical;
    }

    return normalizeWebsiteUrl(canonical) ?? canonical;
  }

  if (platform === "signal") {
    const digits = canonical.replace(/\D/gu, "");
    return digits ? `https://signal.me/#p/${digits}` : "";
  }

  const platformConfig = socialPlatforms[platform];
  if (!platformConfig) {
    return canonical;
  }

  if (canonical.startsWith("http://") || canonical.startsWith("https://")) {
    return canonical;
  }

  if (platform === "whatsapp") {
    return platformConfig.baseUrl + formatWhatsAppNumber(canonical);
  }

  if (platform === "linkedin") {
    return `${platformConfig.baseUrl}${encodeURIComponent(canonical)}`;
  }

  if (platform === "facebook" && FACEBOOK_NUMERIC_ID_RE.test(canonical)) {
    return `https://www.facebook.com/profile.php?id=${canonical}`;
  }

  return platformConfig.baseUrl + canonical;
}

/**
 * Formats a phone number for WhatsApp (removes non-numeric characters).
 */
export function formatWhatsAppNumber(phone: string): string {
  return phone.replace(/\D/gu, "");
}

/**
 * Normalizes a phone-based social value (WhatsApp / Signal) for API storage.
 */
export function normalizePhoneSocialValue(
  platform: "whatsapp" | "signal",
  input: string,
  options?: { defaultCountry?: string | null; dialCode?: string },
): string {
  const trimmed = input.trim();
  if (!trimmed) {
    return "";
  }

  if (platform === "whatsapp") {
    const fromUrl = extractUsername("whatsapp", trimmed);
    if (fromUrl !== trimmed) {
      const digits = formatWhatsAppNumber(fromUrl);
      return digits ? normalizePhoneSocialStorage(`+${digits}`, options) : "";
    }
  }

  return normalizePhoneSocialStorage(trimmed, options);
}

export interface ProcessContactSocialFieldResult {
  error?: string;
  value: string;
}

export type ContactSocialFieldCommitErrorCode = "invalid_website";

export type ContactSocialFieldCommitAction =
  | { action: "noop" }
  | { action: "clear" }
  | { action: "save"; value: string }
  | { action: "error"; code: ContactSocialFieldCommitErrorCode };

/**
 * Resolves what a social-field commit should do given draft input and persisted value.
 * Empty input with a prior value clears; empty with no prior value is a noop.
 */
export function resolveContactSocialFieldCommit(
  field: ContactSocialFieldKey,
  rawValue: string,
  persistedValue: string,
  options?: { defaultCountry?: string | null; dialCode?: string },
): ContactSocialFieldCommitAction {
  const persisted = persistedValue.trim();
  const processed = processContactSocialFieldValue(field, rawValue, options);

  if (processed.error === "invalid_website") {
    return { action: "error", code: "invalid_website" };
  }

  const nextValue = processed.value;

  if (nextValue === persisted) {
    return { action: "noop" };
  }

  if (!nextValue) {
    return persisted ? { action: "clear" } : { action: "noop" };
  }

  return { action: "save", value: nextValue };
}

/**
 * Processes raw user input for a contact social field before PATCH.
 * Mirrors webapp SocialsSection saveField behavior.
 */
export function processContactSocialFieldValue(
  field: ContactSocialFieldKey,
  rawValue: string,
  options?: { defaultCountry?: string | null; dialCode?: string },
): ProcessContactSocialFieldResult {
  const inputValue = rawValue.trim();

  if (!inputValue) {
    return { value: "" };
  }

  if (field === "linkedin" || field === "instagram" || field === "facebook") {
    return { value: canonicalSocialHandle(field, inputValue) ?? "" };
  }

  if (field === "whatsapp" || field === "signal") {
    if (options?.dialCode) {
      const numberOnly = inputValue.replace(/[^\d]/gu, "");
      if (!numberOnly) {
        return { value: "" };
      }

      const normalized = normalizePhoneSocialStorage(inputValue, {
        defaultCountry: options.defaultCountry,
        dialCode: options.dialCode,
      });
      return { value: normalized || combinePhoneNumber(options.dialCode, inputValue) };
    }

    return {
      value: normalizePhoneSocialValue(field, inputValue, {
        defaultCountry: options?.defaultCountry,
      }),
    };
  }

  if (field === "website") {
    const normalizedWebsite = normalizeWebsiteUrl(inputValue);

    if (normalizedWebsite === null) {
      return { error: "invalid_website", value: "" };
    }

    return { value: normalizedWebsite };
  }

  return { value: inputValue };
}
