const PATTERN_5C2F24_RE = /\/$/u;

export { agentRecoveryHint, buildAgentMessage } from "#errors/agent-messages.js";
export {
  API_ERROR_CODE_ENTRIES,
  API_ERROR_CODES,
  type ApiErrorCode,
  type ApiErrorDefinition,
  getErrorDefinition,
  getErrorDocPath,
  isApiErrorCode,
} from "#errors/api-error-codes.generated.js";
export {
  type ApiErrorBody,
  type ApiErrorResponse,
  apiErrorBodySchema,
  apiErrorResponseSchema,
} from "#errors/api-error-response/index.js";
export { API_ERROR_TYPES, type ApiErrorType } from "#errors/api-error-types.js";

export function getErrorDocUrl(code: string, websiteBaseUrl: string): string {
  const base = websiteBaseUrl.replace(PATTERN_5C2F24_RE, "");
  return `${base}/docs/api/errors/${code}`;
}
