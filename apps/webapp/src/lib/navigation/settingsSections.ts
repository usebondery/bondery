/** Pages of Settings, one per topic. The id is the last part of the page path. */
const SETTINGS_SECTION_IDS = [
  "profile",
  "preferences",
  "tags",
  "subscription",
  "advanced",
  "sources",
  "destinations",
  "connections",
] as const;

type SettingsSectionId = (typeof SETTINGS_SECTION_IDS)[number];

const SECTION_IDS = new Set<string>(SETTINGS_SECTION_IDS);
const LEADING_HASH = /^#/u;

/** Targets of hash links inside a section. Stable, so do not make them with `useId()`. */
const SETTINGS_AI_ASSISTANTS_ID = "ai-assistants";
const SETTINGS_CARDDAV_ID = "carddav";
const SETTINGS_API_KEYS_ID = "api-keys";
const SETTINGS_IMPORT_ID = "import";

/**
 * Hash links from the time when Settings was one page, and the page that now holds each target.
 * Bookmarks, emails and docs of older releases still use them.
 */
const SECTION_BY_HASH = new Map<string, SettingsSectionId>([
  ["account", "profile"],
  [SETTINGS_AI_ASSISTANTS_ID, "connections"],
  [SETTINGS_API_KEYS_ID, "connections"],
  [SETTINGS_CARDDAV_ID, "connections"],
  ["connections", "connections"],
  ["data-management", "sources"],
  ["delete-account", "profile"],
  ["destinations", "destinations"],
  ["export", "destinations"],
  [SETTINGS_IMPORT_ID, "sources"],
  ["logout", "profile"],
  ["preferences", "preferences"],
  ["product-analytics", "advanced"],
  ["profile", "profile"],
  ["sources", "sources"],
  ["subscription", "subscription"],
  ["tags", "tags"],
]);

/** `/app/settings` shows this section beside the menu on desktop. */
export const DEFAULT_SETTINGS_SECTION: SettingsSectionId = "profile";

export function isSettingsSectionId(value: string): value is SettingsSectionId {
  return SECTION_IDS.has(value);
}

/** The section that holds the target of a `/app/settings#…` link, or null for an unknown hash. */
export function settingsSectionForHash(hash: string): SettingsSectionId | null {
  return SECTION_BY_HASH.get(hash.replace(LEADING_HASH, "")) ?? null;
}

export type { SettingsSectionId };
export {
  SETTINGS_AI_ASSISTANTS_ID,
  SETTINGS_API_KEYS_ID,
  SETTINGS_CARDDAV_ID,
  SETTINGS_IMPORT_ID,
  SETTINGS_SECTION_IDS,
};
