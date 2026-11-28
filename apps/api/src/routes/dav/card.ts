import type { FastifyReply, FastifyRequest } from "fastify";
import { getCardsByHrefs } from "../../lib/carddav/card-store.js";
import { renderCard } from "../../lib/carddav/render-card.js";
import { readAddressBookSnapshot } from "../../lib/carddav/snapshot.js";
import { sendMethodNotAllowed, sendNotFound } from "../../lib/dav/respond.js";
import { readRequestContext, reconcileForRequest } from "./request-context.js";

const CARD_CONTENT_TYPE = "text/vcard; charset=utf-8";
const WEAK_PREFIX = "W/";

/**
 * True when `If-None-Match` names the card's ETag, or is `*`. Comparison is weak (RFC 9110
 * section 13.1.2), so a `W/` prefix on either side does not matter.
 */
function matchesIfNoneMatch(header: string | undefined, etag: string): boolean {
  if (header === undefined) {
    return false;
  }
  const strip = (value: string) => (value.startsWith(WEAK_PREFIX) ? value.slice(2) : value);
  return header
    .split(",")
    .map((candidate) => candidate.trim())
    .some((candidate) => candidate === "*" || strip(candidate) === strip(etag));
}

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
  if (matchesIfNoneMatch(request.headers["if-none-match"], card.etag)) {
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
