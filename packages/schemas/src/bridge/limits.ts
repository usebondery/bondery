/**
 * Numeric limits for the bridge protocol.
 * This module imports nothing, so the injected connector can read the limits
 * without loading the reply schemas.
 */

/**
 * Errors a connector reply may carry.
 * The hyphenated codes match `SectionErrorCode` in `@bondery/connectors`.
 * `auth_required` and `throttled` are included for the run machine.
 * `throttled` is already a section code. `auth_required` is the extra member.
 * Schemas do not import `@bondery/connectors`. A type check in that package
 * fails the build when the two lists drift.
 */
const BRIDGE_PROTOCOL_ERROR_CODES = [
  "auth-required",
  "auth_required",
  "network",
  "parse-failed",
  "section-absent",
  "selector-miss",
  "throttled",
  "timeout",
  "unknown",
] as const;

const BRIDGE_PROTOCOL_VERSION = 1;
const BRIDGE_REQUEST_ID_MAX_LENGTH = 80;
const BRIDGE_ERROR_MESSAGE_MAX_LENGTH = 500;
const BRIDGE_RECENT_URN_MAX_LENGTH = 200;
const BRIDGE_RECENT_URNS_MAX = 500;
const BRIDGE_DISPLAY_NAME_MAX_LENGTH = 120;
const BRIDGE_DISCOVER_CONNECTIONS_MAX = 500;
const BRIDGE_DISCOVER_STOP_VALUES = [
  "auth_required",
  "end_of_list",
  "page_cap",
  "throttled",
  "watermark",
] as const;

const LINKEDIN_HANDLE_MAX_LENGTH = 100;
const LINKEDIN_CONNECTIONS_BATCH_MAX = 100;
const LINKEDIN_PHOTO_URL_MAX_LENGTH = 2048;

export {
  BRIDGE_DISCOVER_CONNECTIONS_MAX,
  BRIDGE_DISCOVER_STOP_VALUES,
  BRIDGE_DISPLAY_NAME_MAX_LENGTH,
  BRIDGE_ERROR_MESSAGE_MAX_LENGTH,
  BRIDGE_PROTOCOL_ERROR_CODES,
  BRIDGE_PROTOCOL_VERSION,
  BRIDGE_RECENT_URN_MAX_LENGTH,
  BRIDGE_RECENT_URNS_MAX,
  BRIDGE_REQUEST_ID_MAX_LENGTH,
  LINKEDIN_CONNECTIONS_BATCH_MAX,
  LINKEDIN_HANDLE_MAX_LENGTH,
  LINKEDIN_PHOTO_URL_MAX_LENGTH,
};
