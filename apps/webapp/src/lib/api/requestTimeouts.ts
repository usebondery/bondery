/**
 * How long the webapp waits for the API. Each wrapper has a default, and a call that the API
 * needs more time for passes a longer `timeoutMs`.
 */

/** Browser to API: the default of `clientApi*`. */
const CLIENT_TIMEOUT_MS = 30_000;

/** Server render to API: the default of `serverApi*`. The page is blank until it answers. */
const SERVER_TIMEOUT_MS = 15_000;

/** One small request outside the wrappers: sign-in, consent, a probe, the runtime config. */
const SMALL_REQUEST_TIMEOUT_MS = 15_000;

/**
 * Exchanging or refreshing tokens. Longer, because the API rotates the refresh token: giving up
 * on an answer that is on its way signs the user out.
 */
const TOKEN_TIMEOUT_MS = 30_000;

/** A delete, merge or membership change over many rows. The API allows its transaction 60 s. */
const BULK_TIMEOUT_MS = 90_000;

/** A photo, over a slow phone connection. */
const UPLOAD_TIMEOUT_MS = 120_000;

/** Building and downloading the export archive. */
const EXPORT_TIMEOUT_MS = 120_000;

/** Reading or saving an import. The API allows its transaction 120 s, and uploads come first. */
const IMPORT_TIMEOUT_MS = 180_000;

/** The proxy serves all of the above, so it must be the last to give up. */
const PROXY_TIMEOUT_MS = IMPORT_TIMEOUT_MS + 10_000;

export {
  BULK_TIMEOUT_MS,
  CLIENT_TIMEOUT_MS,
  EXPORT_TIMEOUT_MS,
  IMPORT_TIMEOUT_MS,
  PROXY_TIMEOUT_MS,
  SERVER_TIMEOUT_MS,
  SMALL_REQUEST_TIMEOUT_MS,
  TOKEN_TIMEOUT_MS,
  UPLOAD_TIMEOUT_MS,
};
