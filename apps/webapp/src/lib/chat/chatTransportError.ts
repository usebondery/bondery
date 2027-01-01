import { buildApiErrorFromResponse, extractApiErrorFields, isApiError } from "@bondery/helpers/api";
import { parseJson } from "@bondery/helpers/boundary";
import { z } from "zod";

const quotaErrorSchema = z.object({
  error: z.object({ details: z.object({ resetAt: z.string() }) }),
});

/**
 * Turns a chat transport failure into an API error.
 *
 * `DefaultChatTransport` throws with the response body inside the message, so
 * the JSON payload is extracted before the API error shape is built.
 */

function jsonPayloadFromTransportError(error: unknown): string {
  // The text is only parsed for a JSON error body, never shown to a user.
  const resolveBodyText = () => {
    if (error instanceof Error) {
      return String(error.message);
    }
    if (typeof error === "string") {
      return error;
    }
    return JSON.stringify(error);
  };
  const bodyText = resolveBodyText();
  const jsonStart = bodyText.indexOf("{");
  const jsonEnd = bodyText.lastIndexOf("}");

  return jsonStart >= 0 && jsonEnd > jsonStart ? bodyText.slice(jsonStart, jsonEnd + 1) : bodyText;
}

export function chatTransportErrorToApiError(error: unknown) {
  const bodyText = jsonPayloadFromTransportError(error);
  const fields = extractApiErrorFields(bodyText);

  if (!fields.code) {
    return error;
  }

  const resolveStatus = () => {
    if (fields.code === "chat_quota_exceeded") {
      return 403;
    }
    if (fields.code === "service_unavailable") {
      return 503;
    }
    return 500;
  };
  const status = resolveStatus();

  return buildApiErrorFromResponse({ bodyText, status });
}

/** True when the failure is the monthly chat quota. */
export function isChatQuotaError(error: unknown): boolean {
  const apiError = chatTransportErrorToApiError(error);

  return (
    (isApiError(apiError) &&
      (apiError.code === "chat_quota_exceeded" || apiError.status === 403)) ||
    (error instanceof Error && error.message.includes("403"))
  );
}

export function chatQuotaResetAt(error: unknown): string | undefined {
  try {
    return parseJson(jsonPayloadFromTransportError(error), quotaErrorSchema, "chat error body")
      .error.details.resetAt;
  } catch {
    return undefined;
  }
}
