import { isApiError } from "#api/ApiError.js";
import type { ApiErrorTranslateFn } from "#api/types.js";
import { isRequestTimeoutError } from "#http/fetch-with-deadline.js";

export function getUserFacingError(error: unknown, t: ApiErrorTranslateFn): string {
  if (isApiError(error)) {
    return error.getUserMessage(t);
  }

  if (error instanceof Error && (error.name === "AbortError" || isRequestTimeoutError(error))) {
    return t("errors.requestFailed");
  }

  return t("errors.unknown");
}
