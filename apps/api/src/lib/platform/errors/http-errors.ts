import type { ApiErrorCode } from "@bondery/schemas/errors";
import { DomainError } from "../../../domains/_shared/context.js";
import { GENERIC_500_MESSAGE, SERVICE_UNAVAILABLE_MESSAGE } from "./codes.js";

export function unauthorized(message: string, code: ApiErrorCode): DomainError {
  return new DomainError(message, 401, code);
}

/** Only for a caller who proved that the account was theirs. See `resolve-request-auth.ts`. */
export function accountDeleted(): DomainError {
  return unauthorized("The account of this access token was deleted", "account_deleted");
}

export function forbidden(
  message: string,
  code: ApiErrorCode,
  details?: Record<string, unknown>,
): DomainError {
  return new DomainError(message, 403, code, { details });
}

export function badRequest(message: string, code: ApiErrorCode, cause?: unknown): DomainError {
  return new DomainError(message, 400, code, { cause });
}

export function notFound(message: string, code: ApiErrorCode): DomainError {
  return new DomainError(message, 404, code);
}

export function conflict(message: string, code: ApiErrorCode, cause?: unknown): DomainError {
  return new DomainError(message, 409, code, { cause });
}

export function payloadTooLarge(message: string, code: ApiErrorCode, cause?: unknown): DomainError {
  return new DomainError(message, 413, code, { cause });
}

export function internal(code: ApiErrorCode, cause?: unknown): DomainError {
  return new DomainError(GENERIC_500_MESSAGE, 500, code, { cause });
}

export function serviceUnavailable(cause?: unknown): DomainError {
  return new DomainError(SERVICE_UNAVAILABLE_MESSAGE, 503, "service_unavailable", { cause });
}
