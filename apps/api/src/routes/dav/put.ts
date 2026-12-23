import type { FastifyReply, FastifyRequest } from "fastify";
import { DomainError } from "../../domains/_shared/context.js";
import { type DeviceWriteActor, type PutOutcome, putCard } from "../../lib/carddav/device-write.js";
import { sendDavPrecondition, sendMethodNotAllowed, sendNotFound } from "../../lib/dav/respond.js";
import { readRequestContext } from "./request-context.js";

const UTF8_CHARSET = /^(?:utf-8|utf8)$/iu;
const CHARSET_PARAMETER = /;\s*charset\s*=\s*"?(?<charset>[^";]+)"?/iu;

/** A header as one string. Null when the client sent none or sent it twice. */
function headerValue(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

/** Charset named on `Content-Type`, or null when the header omits one. */
function namedCharset(contentType: string | undefined): string | null {
  if (contentType === undefined) {
    return null;
  }
  const value = CHARSET_PARAMETER.exec(contentType)?.groups?.["charset"]?.trim();
  return value === undefined || value === "" ? null : value;
}

/** Maps the outcome of a write to the answer of the route. Shared with `DELETE`. */
function sendWriteOutcome(reply: FastifyReply, outcome: PutOutcome) {
  switch (outcome.status) {
    case 201:
    case 204: {
      // A person card answers no ETag: the server normalizes the card, so the device fetches it.
      const answer = outcome.etag ? reply.header("ETag", outcome.etag) : reply;
      return answer.code(outcome.status).send();
    }
    case 400:
      return reply.code(400).send();
    case 409:
      return outcome.reason === "no-uid-conflict"
        ? sendDavPrecondition(reply, 409, "no-uid-conflict")
        : reply.code(409).send();
    case 503:
      return reply.code(503).header("Retry-After", outcome.retryAfterSeconds).send();
    case 507:
      return outcome.reason === "max-resource-size"
        ? sendDavPrecondition(reply, 507, "max-resource-size")
        : reply.code(507).send();
    default:
      return reply.code(outcome.status).send();
  }
}

/**
 * `PUT` of a card: create, edit, or store a group card. A path that is not a card of the user
 * answers 404 first, so a foreign path looks like a missing one. `PUT` on a collection is 405.
 */
async function handlePut(request: FastifyRequest, reply: FastifyReply) {
  const { device, email, resource } = readRequestContext(request);
  if (!resource) {
    return sendNotFound(reply);
  }
  if (resource.kind !== "card") {
    return sendMethodNotAllowed(reply);
  }
  if (typeof request.body !== "string") {
    return reply.code(415).send();
  }
  const charset = namedCharset(headerValue(request.headers["content-type"]) ?? undefined);
  if (charset !== null && !UTF8_CHARSET.test(charset)) {
    return reply.code(415).send();
  }

  const actor: DeviceWriteActor = { email, id: device.id, userId: device.userId };
  try {
    const outcome = await putCard(actor, {
      ifMatch: headerValue(request.headers["if-match"]),
      ifNoneMatch: headerValue(request.headers["if-none-match"]),
      name: resource.name,
      text: request.body,
    });
    return sendWriteOutcome(reply, outcome);
  } catch (error) {
    if (error instanceof DomainError && error.statusCode < 500) {
      request.log.warn({ code: error.code, deviceId: device.id }, "carddav: card refused");
      return reply.code(400).send();
    }
    throw error;
  }
}

export { handlePut, headerValue, sendWriteOutcome };
