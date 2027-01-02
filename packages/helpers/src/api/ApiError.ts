import type { ApiErrorType } from "@bondery/schemas/errors";
import { isApiErrorCode } from "@bondery/schemas/errors";
import type { ApiErrorTranslateFn } from "#api/types.js";

/** Why the server says a session ended. It decides which page the person sees last. */
type SessionEndReason = "account_deleted" | "session_expired";

/**
 * Codes that mean a Bondery session ended, each with its reason.
 *
 * Status alone is not enough. An outside provider can answer a Bondery request with its own 401,
 * and a client that reads every 401 as its own session ending signs the user out over a failure
 * they did not cause (GitHub issue #182). Only these codes end a session.
 */
const SESSION_END_REASONS = new Map<string, SessionEndReason>([
  ["account_deleted", "account_deleted"],
  ["auth_required", "session_expired"],
]);

export type { SessionEndReason };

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

/** The reason an error body code gives for an ended session, or null when it reports none. */
export function sessionEndReasonFromCode(code: string | null | undefined): SessionEndReason | null {
  return SESSION_END_REASONS.get(code ?? "") ?? null;
}

/** The reason a thrown transport error gives for an ended session, or null when it reports none. */
export function sessionEndReasonFromError(error: unknown): SessionEndReason | null {
  return isApiError(error) && error.status === 401 ? sessionEndReasonFromCode(error.code) : null;
}
