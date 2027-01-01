import { isUrlOnDomain } from "#security/host-match.js";
import { normalizeWebsiteUrl } from "#socials/normalize-website-url.js";
import {
  type ContactSocialFieldCommitAction,
  type ContactSocialFieldKey,
  normalizePhoneSocialValue,
  processContactSocialFieldValue,
  resolveContactSocialFieldCommit,
} from "#socials/socials-helpers.js";

const HTTPS_RE = /^https?:\/\//iu;
/** `https://…`, `www.…`, or a host with a path. */
const LINK_RE = /^(?:https?:\/\/|www\.|[^\s/@]+\.[^\s/@]+\/)/iu;

type SocialInputRerouteReason = "wrong_platform" | "looks_like_phone" | "looks_like_website";

type AnalyzeSocialFieldInputResult =
  | { outcome: "commit"; action: ContactSocialFieldCommitAction }
  | {
      outcome: "suggest_reroute";
      suggestedField: ContactSocialFieldKey;
      value: string;
      reason: SocialInputRerouteReason;
      targetHasValue: boolean;
    };

interface AnalyzeSocialFieldInputOptions {
  defaultCountry?: string | null;
  dialCode?: string;
  persistedByField?: Partial<Record<ContactSocialFieldKey, string>>;
  skipReroute?: boolean;
}

const HANDLE_FIELDS = new Set<ContactSocialFieldKey>(["linkedin", "instagram", "facebook"]);

function detectPlatformFromUrl(
  input: string,
): "facebook" | "instagram" | "linkedin" | "signal" | "whatsapp" | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }

  if (isUrlOnDomain(trimmed, "instagram.com", "instagr.am")) {
    return "instagram";
  }

  if (isUrlOnDomain(trimmed, "facebook.com", "fb.com")) {
    return "facebook";
  }

  if (isUrlOnDomain(trimmed, "linkedin.com")) {
    return "linkedin";
  }

  if (isUrlOnDomain(trimmed, "wa.me", "api.whatsapp.com")) {
    return "whatsapp";
  }

  if (isUrlOnDomain(trimmed, "signal.me")) {
    return "signal";
  }

  return null;
}

/** Fewest digits a string needs before it can read as a phone number. */
const MIN_PHONE_DIGITS = 7;

function looksLikePhone(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed) {
    return false;
  }

  const digits = trimmed.replace(/\D/gu, "");
  if (digits.length < MIN_PHONE_DIGITS) {
    return false;
  }

  if (trimmed.startsWith("+")) {
    return true;
  }

  const nonSpace = trimmed.replace(/\s/gu, "");
  const nonDigitChars = nonSpace.replace(/\d/gu, "").length;
  return nonDigitChars <= 2;
}

function looksLikeGenericWebsite(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed) {
    return false;
  }

  if (detectPlatformFromUrl(trimmed)) {
    return false;
  }

  if (HTTPS_RE.test(trimmed) || trimmed.includes(".")) {
    return normalizeWebsiteUrl(trimmed) !== null;
  }

  return false;
}

function getTargetHasValue(
  suggestedField: ContactSocialFieldKey,
  value: string,
  persistedByField?: Partial<Record<ContactSocialFieldKey, string>>,
): boolean {
  const targetPersisted = (persistedByField?.[suggestedField] ?? "").trim();
  if (!targetPersisted) {
    return false;
  }

  return targetPersisted !== value.trim();
}

function suggestReroute(
  fromField: ContactSocialFieldKey,
  suggestedField: ContactSocialFieldKey,
  rawValue: string,
  reason: SocialInputRerouteReason,
  options?: AnalyzeSocialFieldInputOptions,
): AnalyzeSocialFieldInputResult | null {
  if (suggestedField === fromField) {
    return null;
  }

  const processed = processContactSocialFieldValue(suggestedField, rawValue, {
    defaultCountry: options?.defaultCountry,
    dialCode: options?.dialCode,
  });

  if (processed.error || !processed.value) {
    return null;
  }

  return {
    outcome: "suggest_reroute",
    reason,
    suggestedField,
    targetHasValue: getTargetHasValue(suggestedField, processed.value, options?.persistedByField),
    value: processed.value,
  };
}

export type {
  AnalyzeSocialFieldInputOptions,
  AnalyzeSocialFieldInputResult,
  SocialInputRerouteReason,
};

/**
 * The field that a link belongs to, or `null` when the text is not a link. A username can hold a
 * dot (`ada.lovelace`), so a dot alone does not make a link.
 */
export function detectSocialLinkField(input: string): ContactSocialFieldKey | null {
  const trimmed = input.trim();
  const platform = detectPlatformFromUrl(trimmed);
  if (platform) {
    return platform;
  }
  return LINK_RE.test(trimmed) && normalizeWebsiteUrl(trimmed) ? "website" : null;
}

/**
 * Analyzes social field input for commit vs. cross-field reroute suggestions.
 */
export function analyzeSocialFieldInput(
  field: ContactSocialFieldKey,
  rawValue: string,
  persistedValue: string,
  options?: AnalyzeSocialFieldInputOptions,
): AnalyzeSocialFieldInputResult {
  const action = resolveContactSocialFieldCommit(field, rawValue, persistedValue, {
    defaultCountry: options?.defaultCountry,
    dialCode: options?.dialCode,
  });

  if (action.action === "noop" || action.action === "clear" || action.action === "error") {
    return { action, outcome: "commit" };
  }

  if (options?.skipReroute) {
    return { action, outcome: "commit" };
  }

  const inputValue = rawValue.trim();
  if (!inputValue) {
    return { action, outcome: "commit" };
  }

  const detectedPlatform = detectPlatformFromUrl(inputValue);
  if (detectedPlatform) {
    const reroute = suggestReroute(field, detectedPlatform, inputValue, "wrong_platform", options);
    if (reroute) {
      return reroute;
    }
  }

  if (HANDLE_FIELDS.has(field)) {
    if (looksLikeGenericWebsite(inputValue)) {
      const websiteValue = normalizeWebsiteUrl(inputValue);
      if (websiteValue) {
        const reroute = suggestReroute(field, "website", inputValue, "looks_like_website", options);
        if (reroute) {
          return reroute;
        }
      }
    }

    if (looksLikePhone(inputValue)) {
      const phoneValue = normalizePhoneSocialValue("whatsapp", inputValue);
      if (phoneValue) {
        const reroute = suggestReroute(field, "whatsapp", inputValue, "looks_like_phone", options);
        if (reroute) {
          return reroute;
        }
      }
    }
  }

  if (field === "website" && looksLikePhone(inputValue)) {
    const phoneValue = normalizePhoneSocialValue("whatsapp", inputValue);
    if (phoneValue) {
      const reroute = suggestReroute(field, "whatsapp", inputValue, "looks_like_phone", options);
      if (reroute) {
        return reroute;
      }
    }
  }

  return { action, outcome: "commit" };
}
