import { normalizeWebsiteUrl } from "#socials/normalize-website-url.js";
import {
  type ContactSocialFieldCommitAction,
  type ContactSocialFieldKey,
  normalizePhoneSocialValue,
  processContactSocialFieldValue,
  resolveContactSocialFieldCommit,
} from "#socials/socials-helpers.js";

const INSTAGRAM_COM_INSTAGR_AM_RE = /instagram\.com|instagr\.am/iu;
const FACEBOOK_COM_FB_COM_FACEBOOK_COM_RE = /facebook\.com|fb\.com|m\.facebook\.com/iu;
const LINKEDIN_COM_RE = /linkedin\.com/iu;
const WA_ME_API_WHATSAPP_COM_RE = /wa\.me|api\.whatsapp\.com/iu;
const SIGNAL_ME_RE = /signal\.me/iu;
const HTTPS_RE = /^https?:\/\//iu;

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

  if (INSTAGRAM_COM_INSTAGR_AM_RE.test(trimmed)) {
    return "instagram";
  }

  if (FACEBOOK_COM_FB_COM_FACEBOOK_COM_RE.test(trimmed)) {
    return "facebook";
  }

  if (LINKEDIN_COM_RE.test(trimmed)) {
    return "linkedin";
  }

  if (WA_ME_API_WHATSAPP_COM_RE.test(trimmed)) {
    return "whatsapp";
  }

  if (SIGNAL_ME_RE.test(trimmed)) {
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
 * Analyzes social field input for commit vs. cross-field reroute suggestions.
 */
export function analyzeSocialFieldInput(
  field: ContactSocialFieldKey,
  rawValue: string,
  persistedValue: string,
  options?: AnalyzeSocialFieldInputOptions,
): AnalyzeSocialFieldInputResult {
  const inputValue = rawValue.trim();
  if (!options?.skipReroute && inputValue) {
    const detectedPlatform = detectPlatformFromUrl(inputValue);
    if (detectedPlatform) {
      const reroute = suggestReroute(
        field,
        detectedPlatform,
        inputValue,
        "wrong_platform",
        options,
      );
      if (reroute) {
        return reroute;
      }
    }

    if (HANDLE_FIELDS.has(field)) {
      if (looksLikeGenericWebsite(inputValue)) {
        const websiteValue = normalizeWebsiteUrl(inputValue);
        if (websiteValue) {
          const reroute = suggestReroute(
            field,
            "website",
            inputValue,
            "looks_like_website",
            options,
          );
          if (reroute) {
            return reroute;
          }
        }
      }

      if (looksLikePhone(inputValue)) {
        const phoneValue = normalizePhoneSocialValue("whatsapp", inputValue);
        if (phoneValue) {
          const reroute = suggestReroute(
            field,
            "whatsapp",
            inputValue,
            "looks_like_phone",
            options,
          );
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
  }

  const action = resolveContactSocialFieldCommit(field, rawValue, persistedValue, {
    defaultCountry: options?.defaultCountry,
    dialCode: options?.dialCode,
  });
  return { action, outcome: "commit" };
}
