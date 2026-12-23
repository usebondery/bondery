/**
 * Parses a dispatch envelope, runs the LinkedIn op, and builds the reply.
 * Never throws. An invalid envelope or a failed op is `{ ok: false, error }`.
 */

import type { BridgeDispatch, BridgeProtocolErrorCode, BridgeReply } from "@bondery/schemas/bridge";
import { bridgeDispatchSchema } from "@bondery/schemas/bridge/dispatch-schema";
import {
  BRIDGE_ERROR_MESSAGE_MAX_LENGTH,
  BRIDGE_REQUEST_ID_MAX_LENGTH,
} from "@bondery/schemas/bridge/limits";
import { baseline, discover, enrich, type OpOutcome, session } from "#linkedin/ops.js";
import type { LinkedInHost } from "#linkedin/scrape/transport/types.js";

const FALLBACK_REQUEST_ID = "invalid";
const FALLBACK_RUN_ID = "00000000-0000-4000-8000-000000000000";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

function recordOf(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function clipMessage(message: string): string {
  const text = message.trim();
  const usable = text.length > 0 ? text : "The connector failed.";
  return usable.length <= BRIDGE_ERROR_MESSAGE_MAX_LENGTH
    ? usable
    : usable.slice(0, BRIDGE_ERROR_MESSAGE_MAX_LENGTH);
}

function envelopeIds(envelope: unknown): { requestId: string; runId: string } {
  const record = recordOf(envelope);
  const request = record?.["requestId"];
  const run = record?.["runId"];
  const requestId =
    typeof request === "string" &&
    request.length > 0 &&
    request.length <= BRIDGE_REQUEST_ID_MAX_LENGTH
      ? request
      : FALLBACK_REQUEST_ID;
  const runId = typeof run === "string" && UUID_RE.test(run) ? run : FALLBACK_RUN_ID;
  return { requestId, runId };
}

function issueText(error: { issues: readonly { message: string; path: PropertyKey[] }[] }): string {
  const text = error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
      return `${path}${issue.message}`;
    })
    .join(" ");
  return clipMessage(text.length > 0 ? text : "The dispatch envelope is invalid.");
}

function okReply<TResult>(command: BridgeDispatch, result: TResult) {
  return {
    ok: true as const,
    requestId: command.requestId,
    result,
    runId: command.runId,
    v: 1 as const,
  };
}

function errorReply(
  envelope: unknown,
  code: BridgeProtocolErrorCode,
  message: string,
): BridgeReply {
  const ids = envelopeIds(envelope);
  return {
    error: { code, message: clipMessage(message) },
    ok: false,
    requestId: ids.requestId,
    runId: ids.runId,
    v: 1,
  };
}

function runOp(host: LinkedInHost, command: BridgeDispatch): Promise<OpOutcome> {
  switch (command.op) {
    case "baseline":
      return baseline(host);
    case "discover":
      return discover(host, command.args);
    case "enrich":
      return enrich(host, command.args.handle);
    case "session":
      return session(host);
    default: {
      const unreachable: never = command;
      return unreachable;
    }
  }
}

/** Validates `envelope`, runs the op, and returns a reply envelope. */
async function dispatchLinkedIn(host: LinkedInHost, envelope: unknown): Promise<BridgeReply> {
  try {
    const parsed = bridgeDispatchSchema.safeParse(envelope);
    if (!parsed.success) {
      return errorReply(envelope, "parse-failed", issueText(parsed.error));
    }
    const command = parsed.data;
    const outcome = await runOp(host, command);
    if (!outcome.ok) {
      return errorReply(command, outcome.error.code, outcome.error.message);
    }
    switch (outcome.op) {
      case "baseline":
        return okReply(command, outcome.result);
      case "discover":
        return okReply(command, outcome.result);
      case "enrich":
        return okReply(command, outcome.result);
      case "session":
        return okReply(command, outcome.result);
      default: {
        const unreachable: never = outcome;
        return unreachable;
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "The connector failed.";
    return errorReply(envelope, "unknown", message);
  }
}

export { dispatchLinkedIn };
