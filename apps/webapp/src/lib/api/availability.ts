import { ApiError } from "@bondery/helpers/api";
import { isRequestTimeoutError } from "@bondery/helpers/http/fetch-with-deadline";

/** Server-safe check for API gateway / upstream outage responses. */
export function isApiUnavailableResponseStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

/** Check for thrown transport errors: an outage status, a network failure, or a passed deadline. */
export function isApiUnavailableError(error: unknown): boolean {
  if (error instanceof ApiError) {
    return isApiUnavailableResponseStatus(error.status);
  }
  return error instanceof TypeError || isRequestTimeoutError(error);
}
