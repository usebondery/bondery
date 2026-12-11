import { CARDDAV_LIMITS } from "@bondery/schemas";
import type { AppFastifyInstance } from "../platform/fastify-types.js";
import { registerDiscardBodyParser } from "./discard-body-parser.js";
import { MAX_DAV_XML_BYTES } from "./xml/index.js";

/**
 * Body parsers of the DAV plugin. They apply to this plugin only: the REST routes keep their own.
 *
 * - XML (`text/xml`, `application/xml`) reads as a string up to the XML layer's cap, 1 MiB.
 * - A vCard (`text/vcard`, and `text/x-vcard` from older clients) reads as a string up to
 *   `CARDDAV_LIMITS.vcardBodyMaxBytes`. `PUT` of a card reads it. An oversize body answers 413.
 * - Any other type is discarded, so a client with an odd `Content-Type` still gets the real
 *   answer for the route.
 *
 * A body over a cap answers 413. Fastify enforces the cap while it reads the stream.
 */
export function registerDavBodyParsers(fastify: AppFastifyInstance): void {
  fastify.addContentTypeParser(
    ["text/xml", "application/xml"],
    { bodyLimit: MAX_DAV_XML_BYTES, parseAs: "string" },
    (_request, body, done) => {
      done(null, body);
    },
  );
  fastify.addContentTypeParser(
    ["text/vcard", "text/x-vcard"],
    { bodyLimit: CARDDAV_LIMITS.vcardBodyMaxBytes, parseAs: "string" },
    (_request, body, done) => {
      done(null, body);
    },
  );
  registerDiscardBodyParser(fastify);
}
