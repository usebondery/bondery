export {
  ApiError,
  isApiError,
  isSessionExpiredApiError,
  isSessionExpiredErrorCode,
  isUnauthorizedApiError,
} from "#api/ApiError.js";
export { getAuthUserFacingError } from "#api/get-auth-user-facing-error.js";
export { getBetterAuthUserMessage } from "#api/get-better-auth-user-message.js";
export { getUserFacingError } from "#api/get-user-facing-error.js";
export type { ParsedApiErrorFields } from "#api/parse-api-error.js";
export { buildApiErrorFromResponse, extractApiErrorFields } from "#api/parse-api-error.js";
export type { ApiErrorTranslateFn } from "#api/types.js";
