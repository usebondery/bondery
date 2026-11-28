/** Reply helpers shared by the CardDAV route handlers. */

import { CARDDAV_LIMITS } from "@bondery/schemas";
import type { FastifyReply } from "fastify";
import { DAV_ALLOWED_METHODS } from "./protocol.js";
import {
  buildDavError,
  buildMultistatus,
  type DavResponse,
  DavXmlError,
  davName,
} from "./xml/index.js";

const XML_CONTENT_TYPE = "application/xml; charset=utf-8";

/** 403 with a `DAV:error` body that names the precondition, for example `need-privileges`. */
function sendDavPrecondition(reply: FastifyReply, status: number, precondition: string) {
  return reply
    .code(status)
    .header("content-type", XML_CONTENT_TYPE)
    .send(buildDavError(davName(precondition)));
}

/** 405 with the `Allow` list of the address book. */
function sendMethodNotAllowed(reply: FastifyReply) {
  return reply.code(405).header("Allow", DAV_ALLOWED_METHODS.join(", ")).send();
}

/** A 404 with no body. Foreign and missing resources both end here. */
function sendNotFound(reply: FastifyReply) {
  return reply.code(404).send();
}

/** 507 when an answer would pass `CARDDAV_LIMITS.multistatusMaxBytes`. The body stays empty. */
function sendResponseTooLarge(reply: FastifyReply) {
  return reply.code(507).send();
}

/**
 * Builds the 207 body. `syncToken` adds the top-level token of a `sync-collection` answer.
 *
 * @returns Null when the body is over `CARDDAV_LIMITS.multistatusMaxBytes`.
 */
function renderMultistatus(responses: DavResponse[], syncToken?: string): string | null {
  const body = buildMultistatus(responses, syncToken === undefined ? undefined : { syncToken });
  return Buffer.byteLength(body, "utf8") > CARDDAV_LIMITS.multistatusMaxBytes ? null : body;
}

function sendMultistatusBody(reply: FastifyReply, body: string) {
  return reply.code(207).header("content-type", XML_CONTENT_TYPE).send(body);
}

/** Sends the 207 answer, or 507 when the body is over the byte cap. */
function sendMultistatus(reply: FastifyReply, responses: DavResponse[]) {
  const body = renderMultistatus(responses);
  return body === null ? sendResponseTooLarge(reply) : sendMultistatusBody(reply, body);
}

/**
 * Maps a refused XML body to its status (the table in `DavXmlErrorCode`). The message is not
 * returned: a refused body gets an empty answer, so no input text is echoed.
 */
function sendDavXmlError(reply: FastifyReply, error: DavXmlError) {
  switch (error.code) {
    case "body_too_large":
      return reply.code(413).send();
    case "unsupported_report":
      return sendDavPrecondition(reply, 403, "supported-report");
    default:
      return reply.code(400).send();
  }
}

/** Runs a handler and turns a `DavXmlError` into its answer. Other errors reach the app handler. */
async function withDavXmlErrors(
  reply: FastifyReply,
  run: () => Promise<FastifyReply>,
): Promise<FastifyReply> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof DavXmlError) {
      return sendDavXmlError(reply, error);
    }
    throw error;
  }
}

export {
  renderMultistatus,
  sendDavPrecondition,
  sendDavXmlError,
  sendMethodNotAllowed,
  sendMultistatus,
  sendMultistatusBody,
  sendNotFound,
  sendResponseTooLarge,
  withDavXmlErrors,
  XML_CONTENT_TYPE,
};
