import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { prisma } from "@bondery/db";
import { updateContact } from "../domains/contacts/update-contact.js";
import { reconcileAddressBook } from "../lib/carddav/reconcile.js";
import logger from "../lib/platform/logger.js";
import { useDavHarness } from "./dav-route-harness.js";
import {
  cardByHref,
  DAVX5_AGENT,
  fetchCard,
  IOS_CREATE_UID,
  iosCreateCard,
  personRow,
  put,
  richPerson,
  setLine,
  THUNDERBIRD_AGENT,
  thunderbirdCreateCard,
} from "./dav-write-fixtures.js";

const OMIT_YEAR_DATE_PATTERN = /X-ABDATE;[^\r\n]*X-APPLE-OMIT-YEAR=1604:1604-05-17/u;

const NO_UID_CONFLICT_PATTERN = /no-uid-conflict/u;
const MISSING_UID_LINE_PATTERN = /^UID:x\r\n/mu;
const END_VCARD_PATTERN = /\r?\nEND:VCARD/u;
const NICKNAME_PATTERN = /^NICKNAME:Janka/mu;
const CUSTOM_PATTERN = /^X-CUSTOM-FIELD:keep me/mu;

describe("putting a person card", () => {
  const dav = useDavHarness();

  describe("create", () => {
    it("creates the person and its card at the href and UID of the device", async () => {
      const { device } = await dav.setup(["Ada"]);
      const response = await put(dav, device, `${IOS_CREATE_UID}.vcf`, iosCreateCard(), {
        "if-none-match": "*",
        "user-agent": "iOS/17.4 (21E219) dataaccessd/1.0",
      });
      assert.equal(response.statusCode, 201);
      assert.equal(response.headers["etag"], undefined);

      const card = await cardByHref(device.userId, `${IOS_CREATE_UID}.vcf`);
      assert.ok(card?.personId);
      assert.equal(card.uid, IOS_CREATE_UID);
      assert.equal(card.kind, "person");

      const person = await personRow(card.personId);
      assert.equal(person?.firstName, "Jana");
      assert.equal(person?.lastName, "Novak");
      assert.equal(person?.headline, "Designer @Acme");
      assert.deepEqual(
        person?.phones.map((phone) => `${phone.prefix}${phone.value}`),
        ["+420777123456"],
      );
      // An iPhone "mobile" number (TEL;type=CELL) keeps its label in Bondery.
      assert.deepEqual(
        person?.phones.map((phone) => phone.type),
        ["mobile"],
      );
      assert.deepEqual(
        person?.emails.map((email) => email.value),
        ["jana@example.com"],
      );
    });

    it("keeps one card per person after a reconcile", async () => {
      const { device } = await dav.setup(["Ada"]);
      await put(dav, device, `${IOS_CREATE_UID}.vcf`, iosCreateCard(), { "if-none-match": "*" });
      const card = await cardByHref(device.userId, `${IOS_CREATE_UID}.vcf`);
      const revisionBefore = (
        await prisma.carddavAddressBook.findUniqueOrThrow({ where: { userId: device.userId } })
      ).revision;

      await reconcileAddressBook(device.userId);

      const cards = await prisma.carddavCard.findMany({
        where: { deletedAt: null, personId: card?.personId ?? "" },
      });
      assert.equal(cards.length, 1);
      assert.equal(cards[0]?.href, `${IOS_CREATE_UID}.vcf`);
      const revisionAfter = (
        await prisma.carddavAddressBook.findUniqueOrThrow({ where: { userId: device.userId } })
      ).revision;
      assert.equal(revisionAfter, revisionBefore, "the reconcile finds the card current");
    });

    it("creates a person from a Thunderbird card and uses the href name when the UID is missing", async () => {
      const { device } = await dav.setup(["Ada"]);
      const created = await put(dav, device, "tb-1.vcf", thunderbirdCreateCard("tb-1"), {
        "if-none-match": "*",
        "user-agent": THUNDERBIRD_AGENT,
      });
      assert.equal(created.statusCode, 201);

      const withoutUid = thunderbirdCreateCard("x").replace(MISSING_UID_LINE_PATTERN, "");
      const second = await put(dav, device, "no-uid-card.vcf", withoutUid, {
        "if-none-match": "*",
      });
      assert.equal(second.statusCode, 201);
      assert.equal((await cardByHref(device.userId, "no-uid-card.vcf"))?.uid, "no-uid-card");
    });

    it("answers 409 with no-uid-conflict when another card holds the UID", async () => {
      const { device, personIds } = await dav.setup(["Ada"]);
      const existing = await dav.cardRecord(device, personIds[0] as string);
      const response = await put(dav, device, "other.vcf", iosCreateCard(existing.uid), {
        "if-none-match": "*",
      });
      assert.equal(response.statusCode, 409);
      assert.match(response.body, NO_UID_CONFLICT_PATTERN);
      assert.equal(await cardByHref(device.userId, "other.vcf"), null);
    });

    it("answers 412 for If-None-Match on an existing href and for If-Match on a missing one", async () => {
      const { device, personIds } = await dav.setup(["Ada"]);
      const href = `${personIds[0]}.vcf`;
      const { body } = await fetchCard(dav, device, href);
      const taken = await put(dav, device, href, body, { "if-none-match": "*" });
      assert.equal(taken.statusCode, 412);

      const missing = await put(dav, device, "missing.vcf", iosCreateCard(), {
        "if-match": '"anything"',
      });
      assert.equal(missing.statusCode, 412);
    });

    it("answers 400 for text that is not a vCard", async () => {
      const { device } = await dav.setup(["Ada"]);
      const broken = await put(dav, device, "broken.vcf", "not a vcard", { "if-none-match": "*" });
      assert.equal(broken.statusCode, 400);
    });

    it("revives a tombstone at the same href as a new person", async () => {
      const { device } = await dav.setup(["Ada"]);
      await put(dav, device, `${IOS_CREATE_UID}.vcf`, iosCreateCard(), { "if-none-match": "*" });
      const first = await cardByHref(device.userId, `${IOS_CREATE_UID}.vcf`);
      const { etag } = await fetchCard(dav, device, `${IOS_CREATE_UID}.vcf`);
      const removed = await dav.send(device, "DELETE", {
        headers: { "if-match": etag },
        url: `${dav.bookUrl(device)}${IOS_CREATE_UID}.vcf`,
      });
      assert.equal(removed.statusCode, 204);

      const again = await put(dav, device, `${IOS_CREATE_UID}.vcf`, iosCreateCard(), {
        "if-none-match": "*",
      });
      assert.equal(again.statusCode, 201);
      const revived = await cardByHref(device.userId, `${IOS_CREATE_UID}.vcf`);
      assert.equal(revived?.deletedAt, null);
      assert.notEqual(revived?.personId, first?.personId);
    });
  });

  describe("edit", () => {
    it("changes only the group the device changed", async () => {
      const { device, personId } = await richPerson(dav);
      const { body, etag } = await fetchCard(dav, device, `${personId}.vcf`);
      const edited = setLine(body, "TEL", "TEL;TYPE=CELL:+420 700 000 111");

      const response = await put(dav, device, `${personId}.vcf`, edited, { "if-match": etag });
      assert.equal(response.statusCode, 204);
      assert.equal(response.headers["etag"], undefined);

      const person = await personRow(personId);
      assert.deepEqual(
        person?.phones.map((phone) => `${phone.prefix}${phone.value}`),
        ["+420700000111"],
      );
      assert.equal(person?.headline, "Engineer @ Analytical", "the headline is not rewritten");
      assert.equal(person?.emails[0]?.value, "ada@example.com");
      assert.equal(person?.firstName, "Ada");

      const stored = await dav.cardRecord(device, personId);
      assert.notEqual(stored.etag, etag, "the card has a new ETag");
      assert.equal(response.headers["etag"], undefined);
    });

    it("applies a DAVx5 edit of the email", async () => {
      const { device, personId } = await richPerson(dav);
      const { body, etag } = await fetchCard(dav, device, `${personId}.vcf`);
      const edited = setLine(
        setLine(body, "PRODID", "PRODID:+//IDN bitfire.at//DAVx5/4.4.3-ose ez-vcard/0.12.1"),
        "EMAIL",
        "EMAIL;TYPE=WORK:ada@work.example.com",
      );
      const response = await put(
        dav,
        device,
        `${personId}.vcf`,
        `${edited.replace(END_VCARD_PATTERN, "\r\nREV:20261128T101500Z\r\nEND:VCARD")}`,
        { "if-match": etag, "user-agent": DAVX5_AGENT },
      );
      assert.equal(response.statusCode, 204);
      const person = await personRow(personId);
      assert.deepEqual(
        person?.emails.map((email) => [email.value, email.type]),
        [["ada@work.example.com", "work"]],
      );
    });

    it("does not change anything when the device sends the card it holds", async () => {
      const { device, personId } = await richPerson(dav);
      const { body, etag } = await fetchCard(dav, device, `${personId}.vcf`);
      const before = await dav.cardRecord(device, personId);

      const response = await put(dav, device, `${personId}.vcf`, body, { "if-match": etag });
      assert.equal(response.statusCode, 204);

      const after = await dav.cardRecord(device, personId);
      assert.equal(after.etag, before.etag);
      assert.equal(after.revision, before.revision);
      const writes = await prisma.carddavDeviceWrite.count({
        where: { deviceId: device.deviceId },
      });
      assert.equal(writes, 0, "an edit that changes nothing is not counted");
    });

    it("merges an edit that names an older ETag with a Bondery edit of another group", async () => {
      const { ctx, device, personId } = await richPerson(dav);
      const { body, etag: oldEtag } = await fetchCard(dav, device, `${personId}.vcf`);

      await updateContact(ctx, { patch: { headline: "CTO @Analytical" }, personId });
      await reconcileAddressBook(device.userId);
      const current = await dav.cardRecord(device, personId);
      assert.notEqual(current.etag, oldEtag);

      const edited = setLine(body, "TEL", "TEL;TYPE=CELL:+420 700 000 222");
      const response = await put(dav, device, `${personId}.vcf`, edited, { "if-match": oldEtag });
      assert.equal(response.statusCode, 204);

      const person = await personRow(personId);
      assert.equal(person?.headline, "CTO @Analytical", "the Bondery edit survives");
      assert.deepEqual(
        person?.phones.map((phone) => `${phone.prefix}${phone.value}`),
        ["+420700000222"],
        "the device edit survives",
      );
    });

    it("lets the device win when both sides changed one group, and logs the groups only", async () => {
      const { ctx, device, personId } = await richPerson(dav);
      const { body, etag: oldEtag } = await fetchCard(dav, device, `${personId}.vcf`);
      await updateContact(ctx, { patch: { headline: "Bondery Title @BonderyOrg" }, personId });
      await reconcileAddressBook(device.userId);

      const info = mock.method(logger, "info");
      try {
        const edited = setLine(
          setLine(body, "TITLE", "TITLE:DeviceTitle"),
          "ORG",
          "ORG:DeviceOrg;",
        );
        const response = await put(dav, device, `${personId}.vcf`, edited, {
          "if-match": oldEtag,
        });
        assert.equal(response.statusCode, 204);

        const conflict = info.mock.calls.find((call) => call.arguments[1] === "carddav.conflict");
        assert.ok(conflict, "the conflict is logged");
        assert.deepEqual(conflict.arguments[0], {
          deviceId: device.deviceId,
          groups: ["headline"],
          winner: "device",
        });
        assert.ok(!JSON.stringify(info.mock.calls).includes("DeviceTitle"));
      } finally {
        info.mock.restore();
      }
      assert.equal((await personRow(personId))?.headline, "DeviceTitle @DeviceOrg");
    });

    it("answers 412 for a missing or unknown If-Match and accepts a wildcard", async () => {
      const { device, personId } = await richPerson(dav);
      const { body } = await fetchCard(dav, device, `${personId}.vcf`);
      const edited = setLine(body, "TEL", "TEL:+420 700 000 333");
      for (const headers of [{}, { "if-match": '"unknown"' }]) {
        const response = await put(dav, device, `${personId}.vcf`, edited, headers);
        assert.equal(response.statusCode, 412, JSON.stringify(headers));
      }
      assert.equal((await personRow(personId))?.phones[0]?.value, "777123456");

      const wildcard = await put(dav, device, `${personId}.vcf`, edited, { "if-match": "*" });
      assert.equal(wildcard.statusCode, 204);
      assert.equal((await personRow(personId))?.phones[0]?.value, "700000333");
    });

    it("answers 412 for If-None-Match that names the current ETag", async () => {
      const { device, personId } = await richPerson(dav);
      const { body, etag } = await fetchCard(dav, device, `${personId}.vcf`);
      const edited = setLine(body, "TEL", "TEL:+420 700 000 333");
      const current = await put(dav, device, `${personId}.vcf`, edited, {
        "if-match": etag,
        "if-none-match": etag,
      });
      assert.equal(current.statusCode, 412);
      const stale = await put(dav, device, `${personId}.vcf`, edited, {
        "if-match": etag,
        "if-none-match": '"stale-3"',
      });
      assert.equal(stale.statusCode, 204);
    });

    it("answers 415 when Content-Type names a charset other than UTF-8", async () => {
      const { device } = await dav.setup(["Ada"]);
      const response = await put(dav, device, `${IOS_CREATE_UID}.vcf`, iosCreateCard(), {
        "content-type": "text/vcard; charset=ISO-8859-1",
        "if-none-match": "*",
      });
      assert.equal(response.statusCode, 415);
    });

    it("accepts a PUT with no charset as UTF-8", async () => {
      const { device } = await dav.setup(["Ada"]);
      const response = await put(dav, device, `${IOS_CREATE_UID}.vcf`, iosCreateCard(), {
        "content-type": "text/vcard",
        "if-none-match": "*",
      });
      assert.equal(response.statusCode, 201);
    });

    it("answers 412 for a card that Bondery deleted", async () => {
      const { ctx, device, personId } = await richPerson(dav);
      const { body, etag } = await fetchCard(dav, device, `${personId}.vcf`);
      const { deleteContacts } = await import("../domains/contacts/delete-contacts.js");
      await deleteContacts(ctx, [personId]);

      const response = await put(dav, device, `${personId}.vcf`, body, { "if-match": etag });
      assert.equal(response.statusCode, 412);
      assert.equal(await personRow(personId), null, "the person stays deleted");
    });

    it("leaves notes and tag memberships alone", async () => {
      const { device, personId } = await richPerson(dav);
      await prisma.people.update({
        data: { notes: "<p>Private note</p>" },
        where: { id: personId },
      });
      const tag = await prisma.tag.create({ data: { label: "VIP", userId: device.userId } });
      await prisma.peopleTag.create({
        data: { personId, tagId: tag.id, userId: device.userId },
      });
      const { body, etag } = await fetchCard(dav, device, `${personId}.vcf`);

      const edited = setLine(body, "TEL", "TEL:+420 700 000 444");
      const response = await put(dav, device, `${personId}.vcf`, edited, { "if-match": etag });
      assert.equal(response.statusCode, 204);

      const person = await prisma.people.findUniqueOrThrow({
        include: { tags: true },
        where: { id: personId },
      });
      assert.equal(person.notes, "<p>Private note</p>");
      assert.equal(person.tags.length, 1);
    });

    it("writes timezone and language from the device card", async () => {
      const { device, personId } = await richPerson(dav);
      const { body, etag } = await fetchCard(dav, device, `${personId}.vcf`);
      let edited = setLine(body, "TZ", "TZ;VALUE=TEXT:Europe/Berlin");
      edited = setLine(edited, "LANG", "LANG:de");

      const response = await put(dav, device, `${personId}.vcf`, edited, { "if-match": etag });
      assert.equal(response.statusCode, 204);

      const person = await personRow(personId);
      assert.equal(person?.timezone, "Europe/Berlin");
      assert.equal(person?.language, "de");
    });

    it("keeps properties without a mapping and serves them back", async () => {
      const { device } = await dav.setup(["Ada"]);
      await put(dav, device, `${IOS_CREATE_UID}.vcf`, iosCreateCard(), { "if-none-match": "*" });
      const { body } = await fetchCard(dav, device, `${IOS_CREATE_UID}.vcf`);
      assert.match(body, NICKNAME_PATTERN);
      assert.match(body, CUSTOM_PATTERN);

      const card = await cardByHref(device.userId, `${IOS_CREATE_UID}.vcf`);
      const person = await personRow(card?.personId ?? "");
      assert.ok(person?.vcardExtras, "the extras are stored with the person");
    });

    it("serializes two edits that name the same ETag, and both survive", async () => {
      const { device, personId } = await richPerson(dav);
      const { body, etag } = await fetchCard(dav, device, `${personId}.vcf`);
      const phoneEdit = setLine(body, "TEL", "TEL:+420 700 000 555");
      const emailEdit = setLine(body, "EMAIL", "EMAIL;TYPE=HOME:ada@new.example.com");

      const [first, second] = await Promise.all([
        put(dav, device, `${personId}.vcf`, phoneEdit, { "if-match": etag }),
        put(dav, device, `${personId}.vcf`, emailEdit, { "if-match": etag }),
      ]);
      assert.equal(first.statusCode, 204);
      assert.equal(second.statusCode, 204);

      const person = await personRow(personId);
      assert.equal(person?.phones[0]?.value, "700000555");
      assert.equal(person?.emails[0]?.value, "ada@new.example.com");
    });

    it("writes the person change to sync_change_log in the same commit", async () => {
      const { device, personId } = await richPerson(dav);
      const { body, etag } = await fetchCard(dav, device, `${personId}.vcf`);
      const before = await prisma.syncChangeLog.count({ where: { userId: device.userId } });

      const edited = setLine(body, "TEL", "TEL:+420 700 000 666");
      await put(dav, device, `${personId}.vcf`, edited, { "if-match": etag });

      const rows = await prisma.syncChangeLog.findMany({
        orderBy: { serverSequence: "desc" },
        take: 10,
        where: { entityId: personId, tableName: "people", userId: device.userId },
      });
      const total = await prisma.syncChangeLog.count({ where: { userId: device.userId } });
      assert.ok(total > before, "the edit adds change-log rows");
      assert.ok(rows.length > 0, "the person row is in the log");
      const writes = await prisma.carddavDeviceWrite.findMany({
        where: { deviceId: device.deviceId },
      });
      assert.deepEqual(
        writes.map((row) => row.kind),
        ["edit"],
      );
    });
  });
});

describe("a date without a year (ADR 0042)", () => {
  const dav = useDavHarness();

  it("stores the DAVx5 anniversary without a year and reads it back with the parameter", async () => {
    const { device } = await dav.setup(["Ada"]);
    const href = "davx5-anniversary.vcf";
    const card = setLine(
      thunderbirdCreateCard("davx5-anniversary"),
      "item1.X-ABDATE",
      "item1.X-ABDATE:1604-05-17\r\nitem1.X-ABLabel:_$!<Anniversary>!$_",
    );

    const response = await put(dav, device, href, card, {
      "if-none-match": "*",
      "user-agent": DAVX5_AGENT,
    });

    assert.equal(response.statusCode, 201);
    const stored = await cardByHref(device.userId, href);
    const dates = await prisma.peopleImportantDate.findMany({
      where: { personId: stored?.personId ?? "" },
    });
    assert.deepEqual(
      dates.map((entry) => [entry.type, entry.date.toISOString().slice(0, 10)]),
      [["anniversary", "1604-05-17"]],
    );
    const { body } = await fetchCard(dav, device, href);
    assert.match(body, OMIT_YEAR_DATE_PATTERN);
  });
});
