import { CARDDAV_LIMITS } from "@bondery/schemas";
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  formatFirstSyncToken,
  formatSyncToken,
  getCardsByHrefs,
} from "../../lib/carddav/card-store.js";
import { renderCards } from "../../lib/carddav/render-card.js";
import { readAddressBookSnapshot } from "../../lib/carddav/snapshot.js";
import {
  readSyncChanges,
  type SyncChange,
  type SyncChangesResult,
} from "../../lib/carddav/sync-changes.js";
import { recordDeviceSynced } from "../../lib/dav/device-activity.js";
import {
  addressBookHref,
  cardHref,
  pathnameOfHref,
  resolveDavResource,
} from "../../lib/dav/paths.js";
import { cardProperties, selectProperties } from "../../lib/dav/properties.js";
import {
  renderMultistatus,
  sendDavPrecondition,
  sendMultistatusBody,
  sendNotFound,
  sendResponseTooLarge,
  withDavXmlErrors,
} from "../../lib/dav/respond.js";
import {
  cardName,
  type DavResponse,
  parseReport,
  type QName,
  type ReportRequest,
  sameQName,
} from "../../lib/dav/xml/index.js";
import { type DavDevice, readRequestContext, reconcileForRequest } from "./request-context.js";

/** Cards fetched and rendered per step, so one batch never holds a thousand photos. */
const RENDER_SLICE_SIZE = 100;

type MultigetReport = Extract<ReportRequest, { kind: "addressbook-multiget" }>;
type QueryReport = Extract<ReportRequest, { kind: "addressbook-query" }>;
type SyncReport = Extract<ReportRequest, { kind: "sync-collection" }>;
type SyncChangesPage = Extract<SyncChangesResult, { kind: "changes" }>;

interface CardAnswers {
  /** Names the address book holds as live cards, in the order they were answered. */
  found: Set<string>;
  responses: DavResponse[];
}

function asksForAddressData(props: QName[]): boolean {
  return props.some((prop) => sameQName(prop, cardName("address-data")));
}

function* slicesOf<T>(items: T[], size: number): Generator<T[]> {
  for (let start = 0; start < items.length; start += size) {
    yield items.slice(start, start + size);
  }
}

/**
 * Answers one response per live card among `names`. When the client asks for `address-data`, the
 * cards render in slices. The running size of the vCards stops the work at the response cap, so a
 * thousand large photos never pile up in memory.
 *
 * The client may ask for vCard 4.0. The address book advertises 3.0 only, so every card renders
 * as 3.0.
 *
 * @returns Null when the answer would pass `CARDDAV_LIMITS.multistatusMaxBytes`.
 */
async function answerCards(
  device: DavDevice,
  addressBookId: string,
  names: string[],
  props: QName[],
): Promise<CardAnswers | null> {
  const wantsData = asksForAddressData(props);
  const answers: CardAnswers = { found: new Set(), responses: [] };
  let renderedBytes = 0;

  for (const slice of slicesOf(names, RENDER_SLICE_SIZE)) {
    const cards = await getCardsByHrefs(addressBookId, slice);
    const rendered = wantsData ? await renderCards(cards, "3.0") : [];
    for (const [index, card] of cards.entries()) {
      const body = rendered[index]?.body;
      renderedBytes += body ? Buffer.byteLength(body, "utf8") : 0;
      answers.found.add(card.href);
      answers.responses.push({
        href: cardHref(device.userId, card.href),
        propstats: selectProperties({ kind: "prop", props }, cardProperties(card.etag, body)),
      });
    }
    if (renderedBytes > CARDDAV_LIMITS.multistatusMaxBytes) {
      return null;
    }
  }
  return answers;
}

interface HrefTarget {
  /** The href exactly as the client sent it. */
  given: string;
  /** Card file name, or null when the href is not a card of this address book. */
  name: string | null;
}

/** Reads an href as a card of the signed-in user. Absolute URLs and paths both work. */
function readHrefTarget(href: string, userId: string): HrefTarget {
  const pathname = pathnameOfHref(href);
  const resource = pathname ? resolveDavResource(pathname, userId) : null;
  return { given: href, name: resource?.kind === "card" ? resource.name : null };
}

async function answerMultiget(
  report: MultigetReport,
  context: { device: DavDevice; done: boolean },
  reply: FastifyReply,
  log: FastifyRequest["log"],
) {
  const { device, done } = context;
  const snapshot = await readAddressBookSnapshot(device.userId, false);
  if (!snapshot) {
    throw new Error("Address book missing after reconcile");
  }

  const targets = report.hrefs.map((href) => readHrefTarget(href, device.userId));
  const names = [...new Set(targets.flatMap((target) => (target.name ? [target.name] : [])))];
  const answers = await answerCards(device, snapshot.state.addressBookId, names, report.props);
  if (!answers) {
    return sendResponseTooLarge(reply);
  }

  const responses = [...answers.responses];
  const answered = new Set<string>();
  for (const target of targets) {
    if (target.name === null) {
      responses.push({ href: target.given, status: 404 });
    } else if (!(answers.found.has(target.name) || answered.has(target.name))) {
      responses.push({ href: cardHref(device.userId, target.name), status: 404 });
    }
    if (target.name !== null) {
      answered.add(target.name);
    }
  }

  return finishCardAnswer(reply, responses, { device, done, log });
}

/**
 * `addressbook-query`. This milestone ignores the filter and answers every live card, cut to
 * `limit`. A client that filters on the server (a search box) then gets more cards than it asked
 * for, and filters them itself. Real filtering ships with the query work.
 */
async function answerQuery(
  report: QueryReport,
  context: { device: DavDevice; done: boolean },
  reply: FastifyReply,
  log: FastifyRequest["log"],
) {
  const { device, done } = context;
  const snapshot = await readAddressBookSnapshot(device.userId, true);
  if (!snapshot) {
    throw new Error("Address book missing after reconcile");
  }

  const listed =
    report.limit === null ? snapshot.cards : snapshot.cards.slice(0, Math.max(report.limit, 0));
  let responses: DavResponse[];
  if (asksForAddressData(report.props)) {
    const names = listed.map((card) => card.href);
    const answers = await answerCards(device, snapshot.state.addressBookId, names, report.props);
    if (!answers) {
      return sendResponseTooLarge(reply);
    }
    ({ responses } = answers);
  } else {
    responses = listed.map((card) => ({
      href: cardHref(device.userId, card.href),
      propstats: selectProperties({ kind: "prop", props: report.props }, cardProperties(card.etag)),
    }));
  }

  return finishCardAnswer(reply, responses, { device, done, log });
}

function continuationToken(result: SyncChangesPage, last: SyncChange): string {
  return result.page === "first"
    ? formatFirstSyncToken(result.generation, result.snapshotRevision, last.href)
    : formatSyncToken(result.generation, last.revision);
}

/**
 * Drops trailing card responses until the 207 body fits. A single card that cannot fit still
 * answers empty HTTP 507.
 */
function fitSyncMultistatus(
  cardResponses: DavResponse[],
  changes: SyncChange[],
  result: SyncChangesPage,
  userId: string,
): { body: string; complete: boolean } | null {
  let kept = cardResponses;
  let keptChanges = changes;
  let { complete, syncToken } = result;
  for (;;) {
    const responses = complete ? kept : [...kept, { href: addressBookHref(userId), status: 507 }];
    const body = renderMultistatus(responses, syncToken);
    if (body !== null) {
      return { body, complete };
    }
    if (kept.length <= 1) {
      return null;
    }
    kept = kept.slice(0, -1);
    keptChanges = keptChanges.slice(0, -1);
    complete = false;
    const last = keptChanges.at(-1);
    if (!last) {
      return null;
    }
    syncToken = continuationToken(result, last);
  }
}

/**
 * Renders live cards for a sync-collection page. Stops before the vCard bytes pass the
 * multistatus cap, so a handful of large photos never force an empty HTTP 507.
 */
async function renderSyncLiveCards(
  device: DavDevice,
  addressBookId: string,
  names: string[],
): Promise<{ bodies: Map<string, string>; truncatedAt: string | null }> {
  const bodies = new Map<string, string>();
  let renderedBytes = 0;
  for (const slice of slicesOf(names, RENDER_SLICE_SIZE)) {
    const cards = await getCardsByHrefs(addressBookId, slice);
    const rendered = await renderCards(cards, "3.0");
    for (const [index, card] of cards.entries()) {
      const body = rendered[index]?.body ?? "";
      const size = Buffer.byteLength(body, "utf8");
      if (renderedBytes + size > CARDDAV_LIMITS.multistatusMaxBytes) {
        return { bodies, truncatedAt: card.href };
      }
      bodies.set(cardHref(device.userId, card.href), body);
      renderedBytes += size;
    }
  }
  return { bodies, truncatedAt: null };
}

function syncCardResponse(
  device: DavDevice,
  change: SyncChange,
  props: QName[],
  addressData: Map<string, string> | null,
): DavResponse {
  const href = cardHref(device.userId, change.href);
  if (change.deleted) {
    return { href, status: 404 };
  }
  if (addressData === null) {
    return {
      href,
      propstats: selectProperties({ kind: "prop", props }, cardProperties(change.etag)),
    };
  }
  const body = addressData.get(href);
  if (body === undefined) {
    return { href, status: 404 };
  }
  return {
    href,
    propstats: selectProperties({ kind: "prop", props }, cardProperties(change.etag, body)),
  };
}

/**
 * `sync-collection` (RFC 6578). A tokenless request lists live cards, paged by `limit` and the
 * server cap, with a first-sync token when more remain. A watermark lists each card changed
 * since, in revision order: a live card with its properties, a deleted card with a bare 404. A
 * token the server cannot use answers 403 `valid-sync-token`. When more changes remain, a 507
 * entry for the address book ends the list (section 3.6).
 */
async function answerSyncCollection(
  report: SyncReport,
  context: { device: DavDevice; done: boolean },
  reply: FastifyReply,
  log: FastifyRequest["log"],
) {
  const { device, done } = context;
  const maxChanges = CARDDAV_LIMITS.syncCollectionMaxChanges;
  const result = await readSyncChanges(device.userId, {
    limit: Math.min(report.limit ?? maxChanges, maxChanges),
    syncToken: report.syncToken,
  });
  if (!result) {
    throw new Error("Address book missing after reconcile");
  }
  if (result.kind === "invalid-token") {
    return sendDavPrecondition(reply, 403, "valid-sync-token");
  }

  const liveNames = result.changes.flatMap((change) => (change.deleted ? [] : [change.href]));
  const wantsData = asksForAddressData(report.props);
  const rendered = wantsData
    ? await renderSyncLiveCards(device, result.addressBookId, liveNames)
    : null;

  let { changes } = result;
  let { complete, syncToken } = result;
  if (rendered?.truncatedAt) {
    const stop = changes.findIndex((change) => change.href === rendered.truncatedAt);
    if (stop <= 0) {
      return sendResponseTooLarge(reply);
    }
    changes = changes.slice(0, stop);
    complete = false;
    const last = changes.at(-1);
    if (last) {
      syncToken = continuationToken(result, last);
    }
  }

  const addressData = rendered ? rendered.bodies : null;
  const cardResponses = changes.map((change) =>
    syncCardResponse(device, change, report.props, addressData),
  );
  const fitted = fitSyncMultistatus(
    cardResponses,
    changes,
    { ...result, complete, syncToken },
    device.userId,
  );
  if (!fitted) {
    return sendResponseTooLarge(reply);
  }
  if (done && fitted.complete) {
    await recordDeviceSynced(device, log);
  }
  return sendMultistatusBody(reply, fitted.body);
}

async function finishCardAnswer(
  reply: FastifyReply,
  responses: DavResponse[],
  context: { device: DavDevice; done: boolean; log: FastifyRequest["log"] },
) {
  const body = renderMultistatus(responses);
  if (body === null) {
    return sendResponseTooLarge(reply);
  }
  // The device has the current revision only when the reconcile finished.
  if (context.done) {
    await recordDeviceSynced(context.device, context.log);
  }
  return sendMultistatusBody(reply, body);
}

/** RFC 6578 section 3.3: a `sync-collection` request carries `Depth: 0` or no `Depth` header. */
function isDepthZero(header: string | string[] | undefined): boolean {
  const value = (Array.isArray(header) ? header[0] : header)?.trim();
  return value === undefined || value === "0";
}

/**
 * `REPORT` on the address book: `addressbook-multiget`, `addressbook-query` and
 * `sync-collection`. Any other report and any `REPORT` on another resource answers 403 with the
 * `supported-report` precondition. A `sync-collection` with a `Depth` other than 0 answers 400. More than `multigetMaxHrefs` hrefs answers 403 with
 * `number-of-matches-within-limits`.
 */
async function handleReport(request: FastifyRequest, reply: FastifyReply) {
  const { device, resource } = readRequestContext(request);
  if (!resource) {
    return sendNotFound(reply);
  }
  if (resource.kind !== "addressbook") {
    return sendDavPrecondition(reply, 403, "supported-report");
  }

  return withDavXmlErrors(reply, async () => {
    const body = typeof request.body === "string" ? request.body : "";
    const report = parseReport(body);
    if (
      report.kind === "addressbook-multiget" &&
      report.hrefs.length > CARDDAV_LIMITS.multigetMaxHrefs
    ) {
      return sendDavPrecondition(reply, 403, "number-of-matches-within-limits");
    }

    if (report.kind === "sync-collection" && !isDepthZero(request.headers["depth"])) {
      return reply.code(400).send();
    }

    const { done } = await reconcileForRequest(device.userId);
    const context = { device, done };
    if (report.kind === "sync-collection") {
      return answerSyncCollection(report, context, reply, request.log);
    }
    return report.kind === "addressbook-multiget"
      ? answerMultiget(report, context, reply, request.log)
      : answerQuery(report, context, reply, request.log);
  });
}

export { handleReport };
