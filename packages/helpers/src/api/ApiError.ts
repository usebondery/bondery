import type { ApiErrorType } from "@bondery/schemas/errors";
import { isApiErrorCode } from "@bondery/schemas/errors";
import type { ApiErrorTranslateFn } from "#api/types.js";

/**
 * Codes that mean a Bondery session ended.
 *
 * Status alone is not enough. An outside provider can answer a Bondery request with its own 401,
 * and a client that reads every 401 as its own session ending signs the user out over a failure
 * they did not cause (GitHub issue #182). Only these codes end a session.
 */
const SESSION_EXPIRED_CODES = new Set(["auth_required"]);

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly type: ApiErrorType | null;
  readonly param: string | null;
  readonly docUrl: string | null;
  readonly requestId: string | null;
  readonly developerMessage: string;

  constructor(params: {
    developerMessage: string;
    status: number;
    code: string;
    type?: ApiErrorType | null;
    param?: string | null;
    docUrl?: string | null;
    requestId?: string | null;
  }) {
    super(params.developerMessage);
    this.name = "ApiError";
    this.developerMessage = params.developerMessage;
    this.status = params.status;
    this.code = params.code;
    this.type = params.type ?? null;
    this.param = params.param ?? null;
    this.docUrl = params.docUrl ?? null;
    this.requestId = params.requestId ?? null;
  }

  getUserMessage(t: ApiErrorTranslateFn): string {
    if (this.param) {
      const fieldMessage = t(`errors.validation.${this.param}`, {
        defaultValue: "",
      });
      if (fieldMessage) {
        return fieldMessage;
      }
    }

    if (isApiErrorCode(this.code)) {
      return t(`errors.api.${this.code}`, {
        defaultValue: t("errors.unknown"),
      });
    }

    return t("errors.unknown");
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function isUnauthorizedApiError(error: unknown): boolean {
  return isApiError(error) && error.status === 401;
}

/** True when an error body code reports an ended Bondery session. */
export function isSessionExpiredErrorCode(code: string | null | undefined): boolean {
  return typeof code === "string" && SESSION_EXPIRED_CODES.has(code);
}

/** True when a thrown transport error reports an ended Bondery session. */
export function isSessionExpiredApiError(error: unknown): boolean {
  return isApiError(error) && error.status === 401 && isSessionExpiredErrorCode(error.code);
}
