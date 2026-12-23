/** Re-export canonical error codes from @bondery/schemas. */

export type { ApiErrorCode as ErrorCode } from "@bondery/schemas/errors";
export {
  API_ERROR_CODE_ENTRIES,
  API_ERROR_CODES,
  type ApiErrorCode,
  type ApiErrorType,
  getErrorDefinition,
  getErrorDocUrl,
  isApiErrorCode,
} from "@bondery/schemas/errors";

export const GENERIC_500_MESSAGE = "Internal Server Error";
export const SERVICE_UNAVAILABLE_MESSAGE = "Service unavailable";
/** Names no provider and repeats no provider message, so a failure leaks no configuration. */
export const UPSTREAM_PROVIDER_MESSAGE = "Upstream provider request failed";
/**
 * Names no feature and gives no reason, so a caller cannot tell "the operator turned this off"
 * from "this never existed on any deployment". The 404 status carries the same silence.
 */
export const FEATURE_UNAVAILABLE_MESSAGE = "This feature is not available on this deployment";
/** Says only that a license is missing. It names no feature and no license detail. */
export const LICENSE_REQUIRED_MESSAGE = "This feature needs a license on this deployment";
