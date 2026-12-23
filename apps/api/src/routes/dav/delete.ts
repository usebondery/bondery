import type { FastifyReply, FastifyRequest } from "fastify";
import { deleteCard } from "../../lib/carddav/device-write.js";
import { sendMethodNotAllowed, sendNotFound } from "../../lib/dav/respond.js";
import { headerValue } from "./put.js";
import { readRequestContext } from "./request-context.js";

/**
 * `DELETE` of a card. It needs `If-Match` equal to the current ETag, so a device cannot erase an
 * edit it never saw. A path that is not a card of the user answers 404. `DELETE` on a collection
 * is 405.
 */
async function handleDelete(request: FastifyRequest, reply: FastifyReply) {
  const { device, email, resource } = readRequestContext(request);
  if (!resource) {
    return sendNotFound(reply);
  }
  if (resource.kind !== "card") {
    return sendMethodNotAllowed(reply);
  }

  const outcome = await deleteCard(
    { email, id: device.id, userId: device.userId },
    { ifMatch: headerValue(request.headers["if-match"]), name: resource.name },
  );
  switch (outcome.status) {
    case 503:
      return reply.code(503).header("Retry-After", outcome.retryAfterSeconds).send();
    default:
      return reply.code(outcome.status).send();
  }
}

export { handleDelete };
