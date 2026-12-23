export type {
  AnalyzeSocialFieldInputOptions,
  AnalyzeSocialFieldInputResult,
  SocialInputRerouteReason,
} from "#socials/analyze-social-input.js";
export { analyzeSocialFieldInput } from "#socials/analyze-social-input.js";
export type { WebPageFields } from "#socials/apply-web-page.js";
export { applyWebPage } from "#socials/apply-web-page.js";
export type { CanonicalSocialHandleOptions } from "#socials/canonical.js";
export { canonicalSocialHandle } from "#socials/canonical.js";
export type { CanonicalSocialFixture } from "#socials/canonical-fixtures.js";
export { CANONICAL_SOCIAL_FIXTURES } from "#socials/canonical-fixtures.js";
export { normalizeWebsiteUrl } from "#socials/normalize-website-url.js";
export type { ContactSocialPlatform } from "#socials/social-brand-colors.js";

export { CONTACT_SOCIAL_BRAND_COLORS } from "#socials/social-brand-colors.js";
export type {
  ContactSocialFieldCommitAction,
  ContactSocialFieldCommitErrorCode,
  ContactSocialFieldKey,
  ProcessContactSocialFieldResult,
  SocialPlatformConfig,
} from "#socials/socials-helpers.js";
export {
  CONTACT_SOCIAL_FIELD_KEYS,
  createSocialUrl,
  extractUsername,
  formatWhatsAppNumber,
  normalizePhoneSocialValue,
  processContactSocialFieldValue,
  resolveContactSocialFieldCommit,
  socialPlatforms,
} from "#socials/socials-helpers.js";
