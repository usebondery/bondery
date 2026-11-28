import type { FastifyReply, FastifyRequest } from "fastify";
import { registerDavBodyParsers } from "../../lib/dav/body-parsers.js";
import { recordDeviceSeen } from "../../lib/dav/device-activity.js";
import {
  DAV_COMPLIANCE_HEADER,
  DAV_ROUTE_CONFIG,
  DAV_SHELL_METHODS,
} from "../../lib/dav/protocol.js";
import type { AppRoutePlugin } from "../../lib/platform/fastify-types.js";
import { DAV_TIER } from "../../lib/platform/rate-limit.js";
import { handleGet } from "./card.js";
import { handlePropfind } from "./propfind.js";
import { handleMethodNotAllowed, handleProppatch, handleReadOnlyWrite } from "./refusals.js";
import { handleReport } from "./report.js";

type DavHandler = (request: FastifyRequest, reply: FastifyReply) => Promise<FastifyReply>;

/** One handler per method. Every method the shell registers and is not listed answers 405. */
const HANDLERS: Readonly<Record<string, DavHandler>> = {
  DELETE: handleReadOnlyWrite,
  GET: handleGet,
  HEAD: handleGet,
  PROPFIND: handlePropfind,
  PROPPATCH: handleProppatch,
  PUT: handleReadOnlyWrite,
  REPORT: handleReport,
};

function dispatch(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const handler = HANDLERS[request.method] ?? handleMethodNotAllowed;
  return handler(request, reply);
}

/**
 * Every CardDAV method behind the `davRoutes` shell, which has already verified the device key.
 * This milestone reads: discovery, `PROPFIND`, `addressbook-multiget` and `addressbook-query`
 * `REPORT`s, and `GET` of a card. Writes (`PUT`, `DELETE`) answer 403, and `sync-collection`
 * ships next.
 */
export const davCollectionRoutes: AppRoutePlugin = async (fastify) => {
  registerDavBodyParsers(fastify);

  // The shell verified the key in onRequest. Record the device here, once the route matched.
  fastify.addHook("preHandler", async (request) => {
    if (request.davDevice) {
      await recordDeviceSeen(request.davDevice, request.headers["user-agent"], request.log);
    }
  });

  fastify.addHook("onSend", async (_request, reply) => {
    reply.header("DAV", DAV_COMPLIANCE_HEADER);
  });

  for (const url of ["/", "/*"]) {
    fastify.route({
      config: { ...DAV_ROUTE_CONFIG, rateLimit: DAV_TIER },
      handler: dispatch,
      method: [...DAV_SHELL_METHODS],
      schema: { hide: true },
      url,
    });
  }
};
