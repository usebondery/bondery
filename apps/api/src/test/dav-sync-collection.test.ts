import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { CARDDAV_LIMITS } from "@bondery/schemas";
import { deleteContact } from "../domains/contacts/delete-contact.js";
import { updateContact } from "../domains/contacts/update-contact.js";
import { formatSyncToken, parseSyncToken } from "../lib/carddav/card-store.js";
import { SYNC_INITIAL } from "../lib/dav/xml/fixtures.js";
import { parseXmlTree } from "../lib/dav/xml/tree.js";
import { type Device, useDavHarness, XML } from "./dav-route-harness.js";
import * as xml from "./dav-xml-assertions.js";

const VCARD_START_PATTERN = /BEGIN:VCARD/u;
const VALID_SYNC_TOKEN_ERROR = /<(?<group1>\w+:)?valid-sync-token\s*\/>/u;
const ETAG_AND_CONTENT_TYPE = "<D:getetag/><D:getcontenttype/>";

/** The body DAVx5 and Thunderbird send: prefixed `DAV:`, optional limit. */
function syncBody(token: string, options: { limit?: number; props?: string } = {}): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<D:sync-collection xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:carddav">
  <D:sync-token>${token}</D:sync-token>
  <D:sync-level>1</D:sync-level>
  ${options.limit ? `<D:limit><D:nresults>${options.limit}</D:nresults></D:limit>` : ""}
  <D:prop>${options.props ?? ETAG_AND_CONTENT_TYPE}</D:prop>
</D:sync-collection>`;
}

/** The body iOS sends: default `DAV:` namespace and a tokenless first call. */
function iosSyncBody(token: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<sync-collection xmlns="DAV:">
  <sync-token>${token}</sync-token>
  <sync-level>1</sync-level>
  <prop><getetag/></prop>
</sync-collection>`;
}

function topLevelToken(body: string): string {
  const root = parseXmlTree(body);
  const node = root.children.find((child) => child.name === "sync-token");
  assert.ok(node, "the answer carries a top-level sync-token");
  return node.text;
}

describe("sync-collection on the address book", () => {
  const dav = useDavHarness();

  function report(device: Device, payload: string, headers: Record<string, string> = {}) {
    return dav.send(device, "REPORT", {
      headers: { ...XML, ...headers },
      payload,
      url: dav.bookUrl(device),
    });
  }

  async function initialSync(device: Device) {
    const response = await report(device, SYNC_INITIAL);
    assert.equal(response.statusCode, 207);
    return { entries: xml.readMultistatus(response.body), token: topLevelToken(response.body) };
  }

  async function readBook(device: Device) {
    return prisma.carddavAddressBook.findUniqueOrThrow({ where: { userId: device.userId } });
  }

  async function invalidTokenAnswer(device: Device, token: string) {
    const response = await report(device, syncBody(token));
    return { body: response.body, status: response.statusCode, token };
  }

  function assertInvalidToken(answer: { body: string; status: number; token: string }) {
    assert.equal(answer.status, 403, answer.token);
    assert.match(answer.body, VALID_SYNC_TOKEN_ERROR);
  }

  async function expectInvalidToken(device: Device, token: string) {
    assertInvalidToken(await invalidTokenAnswer(device, token));
  }

  describe("advertising", () => {
    it("reports the sync-token and the sync-collection report on a Depth 0 PROPFIND", async () => {
      const { device } = await dav.setup(["Ada"]);
      const response = await dav.send(device, "PROPFIND", {
        headers: { ...XML, depth: "0" },
        payload: `<propfind xmlns="DAV:"><prop><sync-token/><supported-report-set/></prop></propfind>`,
        url: dav.bookUrl(device),
      });
      const [book] = xml.readMultistatus(response.body);
      assert.ok(book);
      const props = xml.propsWithStatus(book, 200);
      const state = await readBook(device);
      assert.equal(props["sync-token"].text, formatSyncToken(state.generation, state.revision));
      assert.equal(props["sync-token"].text, await dav.ctagOf(device));
      const reports = props["supported-report-set"].children.map(
        (entry) => entry.children[0]?.children[0]?.name,
      );
      assert.deepEqual(reports, ["addressbook-multiget", "addressbook-query", "sync-collection"]);
    });

    it("reports the sync-token on the Depth 1 address-book entry", async () => {
      const { device } = await dav.setup(["Ada"]);
      const response = await dav.send(device, "PROPFIND", {
        headers: { ...XML, depth: "1" },
        payload: `<propfind xmlns="DAV:"><prop><sync-token/><getetag/></prop></propfind>`,
        url: dav.bookUrl(device),
      });
      const [book] = xml.readMultistatus(response.body);
      assert.ok(book);
      assert.ok(xml.propsWithStatus(book, 200)["sync-token"]);
    });
  });

  describe("initial sync", () => {
    it("lists every live card and no tombstone, and returns the current token", async () => {
      const { ctx, device, personIds } = await dav.setup(["Ada", "Grace", "Linus"]);
      await deleteContact(ctx, personIds[2] as string);

      const { entries, token } = await initialSync(device);
      const hrefs = entries.map((entry) => entry.href).sort((a, b) => a.localeCompare(b));
      assert.deepEqual(
        hrefs,
        personIds
          .slice(0, 2)
          .map((id) => dav.cardUrl(device, id))
          .sort((a, b) => a.localeCompare(b)),
      );
      for (const entry of entries) {
        const stored = await dav.cardRecord(
          device,
          entry.href.split("/").pop()?.replace(".vcf", "") ?? "",
        );
        assert.equal(xml.propsWithStatus(entry, 200)["getetag"].text, stored.etag);
      }
      const state = await readBook(device);
      assert.equal(token, formatSyncToken(state.generation, state.revision));
    });

    it("answers the iOS body with a default namespace", async () => {
      const { device } = await dav.setup(["Ada"]);
      const response = await report(device, iosSyncBody(""));
      assert.equal(response.statusCode, 207);
      assert.equal(xml.readMultistatus(response.body).length, 1);
    });

    it("returns address-data when the client asks for it", async () => {
      const { device } = await dav.setup(["Ada"]);
      const response = await report(
        device,
        syncBody("", { props: "<D:getetag/><C:address-data/>" }),
      );
      const [entry] = xml.readMultistatus(response.body);
      assert.ok(entry);
      assert.match(xml.propsWithStatus(entry, 200)["address-data"].text, VCARD_START_PATTERN);
    });

    it("returns an empty address book with a token", async () => {
      const { device } = await dav.setup([]);
      const { entries, token } = await initialSync(device);
      assert.deepEqual(entries, []);
      assert.ok(parseSyncToken(token));
    });

    it("sets last_synced_at when the answer is current", async () => {
      const { device } = await dav.setup(["Ada"]);
      await initialSync(device);
      const row = await prisma.carddavDevice.findUniqueOrThrow({ where: { id: device.deviceId } });
      assert.ok(row.lastSyncedAt);
    });
  });

  describe("incremental sync", () => {
    it("reports one edit and one delete, and nothing for a notes-only edit", async () => {
      const { ctx, device, personIds } = await dav.setup(["Ada", "Grace", "Linus"]);
      const [ada, grace, linus] = personIds as [string, string, string];
      const first = await initialSync(device);

      const idle = await report(device, syncBody(first.token));
      assert.equal(idle.statusCode, 207);
      assert.deepEqual(xml.readMultistatus(idle.body), []);
      assert.equal(topLevelToken(idle.body), first.token);

      await updateContact(ctx, { patch: { notes: "<p>Private</p>" }, personId: ada });
      const notesOnly = await report(device, syncBody(first.token));
      assert.deepEqual(xml.readMultistatus(notesOnly.body), []);
      assert.equal(topLevelToken(notesOnly.body), first.token);

      await updateContact(ctx, { patch: { headline: "Mathematician" }, personId: ada });
      await deleteContact(ctx, linus);
      const changed = await report(device, syncBody(first.token));
      assert.equal(changed.statusCode, 207);
      const entries = xml.readMultistatus(changed.body);
      assert.equal(entries.length, 2);
      const [edited, removed] = entries as [xml.ReadResponse, xml.ReadResponse];
      assert.equal(edited.href, dav.cardUrl(device, ada));
      assert.equal(
        xml.propsWithStatus(edited, 200)["getetag"].text,
        (await dav.cardRecord(device, ada)).etag,
      );
      assert.ok(xml.propsWithStatus(edited, 200)["getcontenttype"]);
      assert.equal(removed.href, dav.cardUrl(device, linus));
      assert.equal(removed.status, 404);
      assert.deepEqual(removed.propstats, []);
      assert.ok(entries.every((entry) => entry.href !== dav.cardUrl(device, grace)));

      const next = topLevelToken(changed.body);
      const state = await readBook(device);
      assert.equal(next, formatSyncToken(state.generation, state.revision));
      const settled = await report(device, syncBody(next));
      assert.deepEqual(xml.readMultistatus(settled.body), []);
    });

    it("lists each changed card once, in revision order", async () => {
      const { ctx, device, personIds } = await dav.setup(["Ada", "Grace"]);
      const [ada, grace] = personIds as [string, string];
      const first = await initialSync(device);

      await updateContact(ctx, { patch: { headline: "One" }, personId: ada });
      await updateContact(ctx, { patch: { headline: "Two" }, personId: grace });
      await updateContact(ctx, { patch: { headline: "Three" }, personId: ada });

      const response = await report(device, iosSyncBody(first.token));
      const hrefs = xml.readMultistatus(response.body).map((entry) => entry.href);
      assert.equal(hrefs.length, 2);
      const stored = await prisma.carddavCard.findMany({
        orderBy: { revision: "asc" },
        where: { personId: { in: [ada, grace] }, userId: device.userId },
      });
      assert.deepEqual(
        hrefs,
        stored.map((card) => dav.cardUrl(device, card.personId as string)),
      );
    });

    it("reports a card that was deleted and then synced from scratch as absent", async () => {
      const { ctx, device, personIds } = await dav.setup(["Ada", "Grace"]);
      await deleteContact(ctx, personIds[0] as string);
      const { entries } = await initialSync(device);
      assert.deepEqual(
        entries.map((entry) => entry.href),
        [dav.cardUrl(device, personIds[1] as string)],
      );
    });
  });

  describe("tokens the server cannot use", () => {
    it("refuses a token from before the last device was removed (new generation)", async () => {
      const { device } = await dav.setup(["Ada"]);
      const { token } = await initialSync(device);
      await prisma.$executeRaw`
        UPDATE carddav_address_books SET generation = gen_random_uuid()
        WHERE user_id = ${device.userId}::uuid
      `;
      await expectInvalidToken(device, token);
      const fresh = await initialSync(device);
      assert.notEqual(fresh.token, token);
    });

    it("refuses a token below a raised tombstone floor and accepts one at the floor", async () => {
      const { ctx, device, personIds } = await dav.setup(["Ada", "Grace"]);
      const { token } = await initialSync(device);
      await updateContact(ctx, { patch: { headline: "One" }, personId: personIds[0] as string });
      const current = await initialSync(device);

      const state = await readBook(device);
      const parsed = parseSyncToken(current.token);
      assert.ok(parsed);
      assert.equal(parsed.kind, "watermark");
      await prisma.carddavAddressBook.update({
        data: { tombstoneFloor: parsed.revision },
        where: { userId: device.userId },
      });
      await expectInvalidToken(device, token);

      const atFloor = await report(
        device,
        syncBody(formatSyncToken(state.generation, parsed.revision)),
      );
      assert.equal(atFloor.statusCode, 207);
    });

    it("refuses malformed, foreign and future tokens", async () => {
      const { device } = await dav.setup(["Ada"]);
      const state = await readBook(device);
      const otherGeneration = formatSyncToken(randomUUID(), state.revision);
      const future = formatSyncToken(state.generation, state.revision + 1n);
      const tokens = [
        "garbage",
        "https://usebondery.com/ns/sync/",
        `https://example.com/ns/sync/${state.generation}-${state.revision}`,
        `https://usebondery.com/ns/sync/not-a-uuid-${state.revision}`,
        `https://usebondery.com/ns/sync/${state.generation}--1`,
        `https://usebondery.com/ns/sync/${state.generation}-1.5`,
        `https://usebondery.com/ns/sync/${state.generation}-99999999999999999999`,
        otherGeneration,
        future,
      ];
      const answers: Awaited<ReturnType<typeof invalidTokenAnswer>>[] = [];
      for (const token of tokens) {
        answers.push(await invalidTokenAnswer(device, token));
      }
      assert.equal(answers.length, tokens.length);
      for (const answer of answers) {
        assertInvalidToken(answer);
      }
    });

    it("refuses another user's token", async () => {
      const mine = await dav.setup(["Ada"]);
      const theirs = await dav.setup(["Grace"]);
      const { token } = await initialSync(theirs.device);
      const answer = await invalidTokenAnswer(mine.device, token);
      assert.equal(answer.status, 403);
      assertInvalidToken(answer);
    });
  });

  describe("truncation", () => {
    it("pages a tokenless first sync at the client limit with a first-sync token", async () => {
      const { device, personIds } = await dav.setup(["A", "B", "C", "D", "E"]);
      const hrefs = personIds
        .map((id) => dav.cardUrl(device, id))
        .sort((left, right) => left.localeCompare(right));
      const page = await report(device, syncBody("", { limit: 2 }));
      assert.equal(page.statusCode, 207);
      const entries = xml.readMultistatus(page.body);
      assert.equal(entries.length, 3);
      assert.deepEqual(
        entries.slice(0, 2).map((entry) => entry.href),
        hrefs.slice(0, 2),
      );
      assert.equal(entries[2]?.status, 507);
      const middle = topLevelToken(page.body);
      const parsed = parseSyncToken(middle);
      assert.equal(parsed?.kind, "first");
      const state = await readBook(device);
      assert.notEqual(middle, formatSyncToken(state.generation, state.revision));

      const seen = entries.slice(0, 2).map((entry) => entry.href);
      let token = middle;
      for (let pages = 0; pages < 5; pages += 1) {
        const next = await report(device, syncBody(token, { limit: 2 }));
        assert.equal(next.statusCode, 207, token);
        const nextEntries = xml.readMultistatus(next.body);
        seen.push(
          ...nextEntries.filter((entry) => entry.status !== 507).map((entry) => entry.href),
        );
        token = topLevelToken(next.body);
        if (nextEntries.every((entry) => entry.status !== 507)) {
          break;
        }
      }
      assert.deepEqual(
        seen.sort((left, right) => left.localeCompare(right)),
        hrefs,
      );
      assert.equal(token, formatSyncToken(state.generation, state.revision));
    });

    it("continues a first-sync page when live cards sit below the tombstone floor", async () => {
      const { device, personIds } = await dav.setup(["A", "B", "C", "D"]);
      await prisma.carddavAddressBook.update({
        data: { tombstoneFloor: 1n },
        where: { userId: device.userId },
      });
      const first = await report(device, syncBody("", { limit: 2 }));
      assert.equal(first.statusCode, 207);
      const token = topLevelToken(first.body);
      assert.equal(parseSyncToken(token)?.kind, "first");
      const next = await report(device, syncBody(token, { limit: 2 }));
      assert.equal(next.statusCode, 207);
      const hrefs = new Set(xml.readMultistatus(next.body).map((entry) => entry.href));
      assert.ok(personIds.some((id) => hrefs.has(dav.cardUrl(device, id))));
    });

    it("cuts a first-sync address-data page at the byte cap with a 507 entry, not an empty 507", async () => {
      const { device } = await dav.setup(["Ada", "Grace", "Linus", "Barbara"]);
      // The cap is the size of a one-card page: one card, its 507 entry and the envelope. A
      // fixed number would be smaller than any real page and force an empty 507.
      const onePage = await report(
        device,
        syncBody("", { limit: 1, props: "<D:getetag/><C:address-data/>" }),
      );
      assert.equal(onePage.statusCode, 207);
      const limits = CARDDAV_LIMITS as { multistatusMaxBytes: number };
      const original = limits.multistatusMaxBytes;
      limits.multistatusMaxBytes = Buffer.byteLength(onePage.body, "utf8");
      try {
        const response = await report(
          device,
          syncBody("", { props: "<D:getetag/><C:address-data/>" }),
        );
        assert.equal(response.statusCode, 207);
        const entries = xml.readMultistatus(response.body);
        assert.ok(entries.some((entry) => entry.status === 507));
        assert.ok(entries.some((entry) => entry.status !== 507));
        assert.equal(parseSyncToken(topLevelToken(response.body))?.kind, "first");
      } finally {
        limits.multistatusMaxBytes = original;
      }
    });

    it("cuts at the limit with a 507 entry and a continuation token, then returns the rest", async () => {
      const { ctx, device, personIds } = await dav.setup(["A", "B", "C", "D", "E"]);
      const first = await initialSync(device);
      for (const [index, personId] of personIds.entries()) {
        await updateContact(ctx, { patch: { headline: `Edit ${index}` }, personId });
      }

      const page = await report(device, syncBody(first.token, { limit: 2 }));
      assert.equal(page.statusCode, 207);
      const entries = xml.readMultistatus(page.body);
      assert.equal(entries.length, 3);
      assert.deepEqual(
        entries.slice(0, 2).map((entry) => entry.href),
        personIds.slice(0, 2).map((id) => dav.cardUrl(device, id)),
      );
      const [overflow] = entries.slice(-1);
      assert.equal(overflow?.href, dav.bookUrl(device));
      assert.equal(overflow?.status, 507);

      const middle = topLevelToken(page.body);
      assert.notEqual(middle, first.token);
      const state = await readBook(device);
      assert.notEqual(middle, formatSyncToken(state.generation, state.revision));

      const seen: string[] = entries.slice(0, 2).map((entry) => entry.href);
      let token = middle;
      for (let pages = 0; pages < 5; pages += 1) {
        const next = await report(device, syncBody(token, { limit: 2 }));
        const nextEntries = xml.readMultistatus(next.body);
        seen.push(
          ...nextEntries.filter((entry) => entry.status !== 507).map((entry) => entry.href),
        );
        token = topLevelToken(next.body);
        const hasMore = nextEntries.some((entry) => entry.status === 507);
        if (hasMore === false) {
          break;
        }
      }
      assert.deepEqual(
        seen,
        personIds.map((id) => dav.cardUrl(device, id)),
      );
      assert.equal(token, formatSyncToken(state.generation, state.revision));
    });

    it("does not set last_synced_at for a cut answer", async () => {
      const { ctx, device, personIds } = await dav.setup(["A", "B", "C"]);
      const first = await initialSync(device);
      await prisma.carddavDevice.update({
        data: { lastSyncedAt: null },
        where: { id: device.deviceId },
      });
      for (const personId of personIds) {
        await updateContact(ctx, { patch: { headline: "Edit" }, personId });
      }
      await report(device, syncBody(first.token, { limit: 1 }));
      const row = await prisma.carddavDevice.findUniqueOrThrow({ where: { id: device.deviceId } });
      assert.equal(row.lastSyncedAt, null);
    });
  });

  describe("request shape", () => {
    it("accepts Depth 0 and refuses another Depth with 400", async () => {
      const { device } = await dav.setup(["Ada"]);
      const ok = await report(device, SYNC_INITIAL, { depth: "0" });
      assert.equal(ok.statusCode, 207);
      for (const depth of ["1", "infinity"]) {
        const refused = await report(device, SYNC_INITIAL, { depth });
        assert.equal(refused.statusCode, 400, depth);
      }
    });

    it("keeps refusing sync-collection on a card", async () => {
      const { device, personIds } = await dav.setup(["Ada"]);
      const response = await dav.send(device, "REPORT", {
        headers: XML,
        payload: SYNC_INITIAL,
        url: dav.cardUrl(device, personIds[0] as string),
      });
      assert.equal(response.statusCode, 403);
    });
  });
});
