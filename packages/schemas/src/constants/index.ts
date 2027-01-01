const BYTES_PER_KIB = 1024;
const BYTES_PER_MIB = BYTES_PER_KIB * BYTES_PER_KIB;
const AVATAR_MAX_MIB = 5;
/** One limit for each part of a name and for a full name typed in one field. */
const NAME_MAX_LENGTH = 200;

/** Most characters of a contact field. Every form, request schema and import reads this list. */
export const CONTACT_FIELD_MAX_LENGTHS = {
  addressLabel: 64,
  dateName: 50,
  dateNote: 50,
  description: 500,
  firstName: NAME_MAX_LENGTH,
  fullName: NAME_MAX_LENGTH,
  headline: 500,
  lastName: NAME_MAX_LENGTH,
  location: 100,
  middleName: NAME_MAX_LENGTH,
  notesHtml: 20_000,
} as const;

export const CONTACT_LIMITS = {
  maxAddresses: 5,
  maxEmails: 5,
  maxImportantDates: 5,
  maxPhones: 5,
} as const;

/** Shared max length for group and tag labels. */
export const GROUP_LABEL_MAX_LENGTH = 100;

/** Most characters of a group description. It is one line under the group name. */
export const GROUP_DESCRIPTION_MAX_LENGTH = 200;

/**
 * Year that a stored `YYYY-MM-DD` date carries when the year is unknown (ADR 0042). Contact apps
 * use the same year, and it is a leap year, so 29 February stays valid.
 */
export const YEARLESS_DATE_SENTINEL = 1604;

/** Year that meant "no year" before ADR 0042. Delete it in release B. */
export const LEGACY_YEARLESS_DATE_SENTINEL = 1904;

/**
 * Moves a `YYYY-MM-DD` date from the legacy placeholder year to `YEARLESS_DATE_SENTINEL`, because
 * an old client or an old export still sends it. Every write path calls this function. Delete it
 * in release B.
 */
export function upgradeLegacyYearlessDate(date: string): string {
  return date.startsWith(`${LEGACY_YEARLESS_DATE_SENTINEL}-`)
    ? `${YEARLESS_DATE_SENTINEL}${date.slice(date.indexOf("-"))}`
    : date;
}

export const IMPORTANT_DATE_TYPES = [
  "birthday",
  "anniversary",
  "nameday",
  "graduation",
  "other",
] as const;

/** Reminder lead times, in days before an important date. */
export const NOTIFY_DAY_BEFORE = 1;
export const NOTIFY_FEW_DAYS_BEFORE = 3;
export const NOTIFY_WEEK_BEFORE = 7;

export const IMPORTANT_DATE_NOTIFY_DAYS = [
  NOTIFY_DAY_BEFORE,
  NOTIFY_FEW_DAYS_BEFORE,
  NOTIFY_WEEK_BEFORE,
] as const;

/** Maximum number of tag ids accepted by a contact filter and by `tag_ids` on the people list query. */
export const MAX_TAG_FILTER_IDS = 20;

/** Maximum number of people in one exported vCard file. */
export const MAX_VCARD_EXPORT_CONTACTS = 50;

/** Maximum number of tool activities stored on one chat message. */
export const CHAT_MESSAGE_MAX_ACTIVITIES = 20;

/** Shortest search text the geocoder accepts. */
export const GEOCODE_SEARCH_MIN_LENGTH = 3;

export const AVATAR_UPLOAD = {
  allowedMimeTypes: ["image/jpeg", "image/jpg", "image/png", "image/gif", "image/webp"] as const,
  maxFileSizeBytes: AVATAR_MAX_MIB * BYTES_PER_MIB,
  maxFileSizeMB: AVATAR_MAX_MIB,
} as const;

/**
 * Largest file an import accepts, in MiB: an export file, an archive, a CSV or a vCard.
 * The API caps every import upload with it and every webapp import dropzone and message reads the
 * same number, so the two cannot disagree.
 */
export const IMPORT_UPLOAD_MAX_MIB = 100;

export const IMPORT_UPLOAD_MAX_BYTES = IMPORT_UPLOAD_MAX_MIB * BYTES_PER_MIB;

export const API_KEY_LIMITS = {
  labelMaxLength: 100,
  maxPerUser: 5,
} as const;

export const PASSKEY_LIMITS = {
  maxPerUser: 5,
  nameMaxLength: 100,
} as const;

export const API_KEY_PREFIX = "bondery_key_" as const;

/** Prefix of a CardDAV device password. REST rejects it and the DAV shell requires it. */
export const CARDDAV_KEY_PREFIX = "bondery_dav_" as const;

/** CardDAV sync limits. Each one bounds memory, request size, or per-user fan-out. */
export const CARDDAV_LIMITS = {
  /** Longest card file name, `.vcf` included. A longer name is echoed in every multistatus. */
  cardNameMaxLength: 255,
  /** Longest device name, also the Better Auth key name limit. */
  deviceNameMaxLength: 100,
  /** Mass-change guard: deletes from one device in the window that pause it. */
  guardMaxDeletes: 20,
  /** Mass-change guard: creates plus edits from one device in the window that pause it. */
  guardMaxWrites: 200,
  /** `Retry-After` a paused device gets. The user resumes it sooner in Settings. */
  guardRetryAfterSeconds: 3600,
  /**
   * Mass-change guard: creates plus edits in the window that pause a device during its setup
   * window. A phone uploads its local-only contacts on first connect, so the steady limit would
   * pause a normal first sync. Deletes keep `guardMaxDeletes`.
   */
  guardSetupMaxWrites: 2000,
  /** Mass-change guard: hours after a device connects in which `guardSetupMaxWrites` applies. */
  guardSetupWindowHours: 24,
  /** Mass-change guard: minutes the counts look back. */
  guardWindowMinutes: 10,
  /** Connected devices per user. Each device owns one key. */
  maxDevicesPerUser: 5,
  /** Opaque (group) cards per address book. */
  maxOpaqueCards: 200,
  /** Hrefs one `addressbook-multiget` may name. */
  multigetMaxHrefs: 1000,
  /** Response bytes after which a multistatus answers 507 instead of a giant body. */
  multistatusMaxBytes: 16_777_216,
  /** Largest vCard the server stores for a card it does not map (group cards). */
  opaqueCardMaxBytes: 262_144,
  /** Persons the reconciler folds into the address book per transaction. */
  reconcileChunkSize: 500,
  /** Changes one `sync-collection` answer holds. More answer 507 with a continuation token. */
  syncCollectionMaxChanges: 1000,
  /** Days a tombstone stays. A token older than the last pruned one then gets a full resync. */
  tombstoneRetentionDays: 180,
  /** Largest vCard body a device may send, and the `max-resource-size` the address book reports. */
  vcardBodyMaxBytes: 3_145_728,
  /** Days an older card version stays as a merge base. The current version always stays. */
  versionRetentionDays: 90,
  /** Older versions kept per card, besides the current one. */
  versionsPerCard: 20,
} as const;

/** Secret chars shown in list UI after the prefix (`bondery_key_abc…`). */
export const API_KEY_START_DISPLAY_SECRET_CHARS = 3;

/** Better Auth `start` field length: prefix + {@link API_KEY_START_DISPLAY_SECRET_CHARS}. */
export const API_KEY_START_DISPLAY_LENGTH =
  API_KEY_PREFIX.length + API_KEY_START_DISPLAY_SECRET_CHARS;

/** Better Auth api-key permission resource (see @better-auth/api-key permissions). */
export const API_KEY_BA_RESOURCE = "api" as const;

/** Allowed Better Auth permission actions for API keys (validation layer). */
export const API_KEY_BA_ACTIONS = ["read", "write", "delete", "full"] as const;

/** Product-facing API key scopes exposed in UI and /me/api-keys. */
export const API_KEY_PERMISSIONS = ["read", "full"] as const;

export * from "#constants/dev-ports.js";
export * from "#constants/import.js";
export * from "#constants/license.js";
