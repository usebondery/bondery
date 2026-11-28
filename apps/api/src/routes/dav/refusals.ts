import type { FastifyReply, FastifyRequest } from "fastify";
import { hrefOfResource } from "../../lib/dav/paths.js";
import {
  sendDavPrecondition,
  sendMethodNotAllowed,
  sendMultistatus,
  sendNotFound,
  withDavXmlErrors,
} from "../../lib/dav/respond.js";
import { xmlEmpty } from "../../lib/dav/xml/index.js";
import { parseProppatch } from "../../lib/dav/xml/parse-proppatch.js";
import { readRequestContext } from "./request-context.js";

/**
 * `PUT` and `DELETE`. The address book is read-only in this milestone, so a device may not write:
 * 403 with `need-privileges`. A path that is not a resource of the user answers 404 first, so a
 * foreign path looks like a missing one.
 */
async function handleReadOnlyWrite(request: FastifyRequest, reply: FastifyReply) {
  if (!readRequestContext(request).resource) {
    return sendNotFound(reply);
  }
  return sendDavPrecondition(reply, 403, "need-privileges");
}

/**
 * `PROPPATCH`. Every property is read-only: the answer is a 207 with a 403 propstat that lists
 * each property the client tried to change.
 */
async function handleProppatch(request: FastifyRequest, reply: FastifyReply) {
  const { device, resource } = readRequestContext(request);
  if (!resource) {
    return sendNotFound(reply);
  }

  return withDavXmlErrors(reply, async () => {
    const body = typeof request.body === "string" ? request.body : "";
    const props = parseProppatch(body);
    const refused = { props: props.map((name) => ({ name, value: xmlEmpty })), status: 403 };
    return sendMultistatus(reply, [
      { href: hrefOfResource(resource, device.userId), propstats: [refused] },
    ]);
  });
}

/** `MKCOL`, `COPY`, `MOVE`, `LOCK`, `UNLOCK`, `MKCALENDAR`, `ACL`, `POST` and `PATCH`. */
async function handleMethodNotAllowed(request: FastifyRequest, reply: FastifyReply) {
  if (!readRequestContext(request).resource) {
    return sendNotFound(reply);
  }
  return sendMethodNotAllowed(reply);
}

export { handleMethodNotAllowed, handleProppatch, handleReadOnlyWrite };
