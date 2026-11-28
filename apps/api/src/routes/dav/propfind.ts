import type { FastifyReply, FastifyRequest } from "fastify";
import { findLiveCardEtag, readAddressBookSnapshot } from "../../lib/carddav/snapshot.js";
import { recordDeviceSynced } from "../../lib/dav/device-activity.js";
import {
  addressBookHref,
  cardHref,
  homeHref,
  principalHref,
  rootHref,
} from "../../lib/dav/paths.js";
import {
  addressBookProperties,
  cardProperties,
  homeProperties,
  principalProperties,
  rootProperties,
  selectProperties,
} from "../../lib/dav/properties.js";
import {
  renderMultistatus,
  sendDavPrecondition,
  sendMultistatus,
  sendMultistatusBody,
  sendNotFound,
  sendResponseTooLarge,
  withDavXmlErrors,
} from "../../lib/dav/respond.js";
import { type DavResponse, type PropfindRequest, parsePropfind } from "../../lib/dav/xml/index.js";
import {
  type DavDevice,
  type DavRequestContext,
  readRequestContext,
  reconcileForRequest,
} from "./request-context.js";

type Depth = 0 | 1 | "infinity" | "invalid";

/**
 * Reads the `Depth` header. A missing header counts as 0 on every resource: RFC 4918 defaults to
 * `infinity`, which this server refuses anyway, and no CardDAV client relies on the default.
 */
function readDepth(header: string | string[] | undefined): Depth {
  const value = (Array.isArray(header) ? header[0] : header)?.trim().toLowerCase();
  switch (value) {
    case undefined:
    case "0":
      return 0;
    case "1":
      return 1;
    case "infinity":
      return "infinity";
    default:
      return "invalid";
  }
}

function entryFor(
  href: string,
  request: PropfindRequest,
  entries: Parameters<typeof selectProperties>[1],
): DavResponse {
  return { href, propstats: selectProperties(request, entries) };
}

async function describeAddressBook(
  context: { device: DavDevice; propfind: PropfindRequest; depth: 0 | 1 },
  reply: FastifyReply,
  log: FastifyRequest["log"],
) {
  const { depth, device, propfind } = context;
  const { done } = await reconcileForRequest(device.userId);
  const snapshot = await readAddressBookSnapshot(device.userId, depth === 1);
  if (!snapshot) {
    throw new Error("Address book missing after reconcile");
  }

  const responses: DavResponse[] = [
    entryFor(
      addressBookHref(device.userId),
      propfind,
      addressBookProperties(device.userId, snapshot.state.ctag),
    ),
    ...snapshot.cards.map((card) =>
      entryFor(cardHref(device.userId, card.href), propfind, cardProperties(card.etag)),
    ),
  ];
  const body = renderMultistatus(responses);
  if (body === null) {
    return sendResponseTooLarge(reply);
  }
  // The device has the current revision only when the reconcile finished.
  if (depth === 1 && done) {
    await recordDeviceSynced(device, log);
  }
  return sendMultistatusBody(reply, body);
}

async function describeHome(
  context: { device: DavDevice; propfind: PropfindRequest; depth: 0 | 1 },
  reply: FastifyReply,
) {
  const { depth, device, propfind } = context;
  const { userId } = device;
  const responses = [entryFor(homeHref(userId), propfind, homeProperties(userId))];
  if (depth === 1) {
    await reconcileForRequest(userId);
    const snapshot = await readAddressBookSnapshot(userId, false);
    if (!snapshot) {
      throw new Error("Address book missing after reconcile");
    }
    responses.push(
      entryFor(
        addressBookHref(userId),
        propfind,
        addressBookProperties(userId, snapshot.state.ctag),
      ),
    );
  }
  return sendMultistatus(reply, responses);
}

async function describeCard(
  context: { device: DavDevice; propfind: PropfindRequest; name: string },
  reply: FastifyReply,
) {
  const { device, name, propfind } = context;
  await reconcileForRequest(device.userId);
  const snapshot = await readAddressBookSnapshot(device.userId, false);
  const etag = snapshot ? await findLiveCardEtag(snapshot.state.addressBookId, name) : null;
  if (etag === null) {
    return sendNotFound(reply);
  }
  return sendMultistatus(reply, [
    entryFor(cardHref(device.userId, name), propfind, cardProperties(etag)),
  ]);
}

async function answerPropfind(
  context: DavRequestContext,
  depth: 0 | 1,
  propfind: PropfindRequest,
  reply: FastifyReply,
  log: FastifyRequest["log"],
) {
  const { device, resource } = context;
  const { userId } = device;
  switch (resource?.kind) {
    case "root":
      return sendMultistatus(reply, [entryFor(rootHref(), propfind, rootProperties(userId))]);
    case "principal":
      return sendMultistatus(reply, [
        entryFor(principalHref(userId), propfind, principalProperties(userId, context.email)),
      ]);
    case "home":
      return describeHome({ depth, device, propfind }, reply);
    case "addressbook":
      return describeAddressBook({ depth, device, propfind }, reply, log);
    case "card":
      return describeCard({ device, name: resource.name, propfind }, reply);
    default:
      return sendNotFound(reply);
  }
}

/**
 * `PROPFIND` on any resource of the tree. Depth 0 answers the resource. Depth 1 adds the members
 * of the home (the address book) and of the address book (every live card, with ETag only).
 * Depth 1 on the root and the principal answers the resource alone: they have no members that a
 * client needs to walk. Depth `infinity` answers 403 with `propfind-finite-depth`.
 */
async function handlePropfind(request: FastifyRequest, reply: FastifyReply) {
  const context = readRequestContext(request);
  if (!context.resource) {
    return sendNotFound(reply);
  }

  const depth = readDepth(request.headers["depth"]);
  if (depth === "infinity") {
    return sendDavPrecondition(reply, 403, "propfind-finite-depth");
  }
  if (depth === "invalid") {
    return reply.code(400).send();
  }

  return withDavXmlErrors(reply, async () => {
    const body = typeof request.body === "string" ? request.body : "";
    return answerPropfind(context, depth, parsePropfind(body), reply, request.log);
  });
}

export { handlePropfind };
