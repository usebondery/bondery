import type { FastifyReply, FastifyRequest } from "fastify";
import { getCardsByHrefs } from "../../lib/carddav/card-store.js";
import { ifNoneMatchMatches } from "../../lib/carddav/preconditions.js";
import { renderCard } from "../../lib/carddav/render-card.js";
import { readAddressBookSnapshot } from "../../lib/carddav/snapshot.js";
import { sendMethodNotAllowed, sendNotFound } from "../../lib/dav/respond.js";
import { readRequestContext, reconcileForRequest } from "./request-context.js";

const CARD_CONTENT_TYPE = "text/vcard; charset=utf-8";

/**
 * `GET` and `HEAD`. A card answers `text/vcard` with a strong `ETag`. A matching `If-None-Match`
 * answers 304 without a body, and without a photo read. A collection answers 405. A missing,
 * deleted or foreign card answers 404.
 */
async function handleGet(request: FastifyRequest, reply: FastifyReply) {
  const { device, resource } = readRequestContext(request);
  if (!resource) {
    return sendNotFound(reply);
  }
  if (resource.kind !== "card") {
    return sendMethodNotAllowed(reply);
  }

  await reconcileForRequest(device.userId);
  const snapshot = await readAddressBookSnapshot(device.userId, false);
  const [card] = snapshot
    ? await getCardsByHrefs(snapshot.state.addressBookId, [resource.name])
    : [];
  if (!card) {
    return sendNotFound(reply);
  }

  const revalidation = reply.header("ETag", card.etag).header("Cache-Control", "no-store");
  if (ifNoneMatchMatches(request.headers["if-none-match"] ?? null, card.etag)) {
    return revalidation.code(304).send();
  }

  const rendered = await renderCard(card, "3.0");
  const answer = revalidation.code(200).header("content-type", CARD_CONTENT_TYPE);
  if (request.method === "HEAD") {
    // A HEAD answer carries the length of the body it stands for, and no body.
    return answer.header("content-length", Buffer.byteLength(rendered.body, "utf8")).send();
  }
  return answer.send(rendered.body);
}

export { handleGet };
