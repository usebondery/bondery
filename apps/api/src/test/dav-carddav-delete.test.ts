import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { updateContact } from "../domains/contacts/update-contact.js";
import { reconcileAddressBook } from "../lib/carddav/reconcile.js";
import { useDavHarness } from "./dav-route-harness.js";
import { cardByHref, fetchCard, personRow, put, richPerson } from "./dav-write-fixtures.js";

const GUARD_DELETES = 21;
const TEL_LINE_PATTERN = /^TEL[^\r\n]*/mu;

describe("deleting a person card and the write guard", () => {
  const dav = useDavHarness();

  it("deletes the person when If-Match names the current ETag", async () => {
    const { device, personId } = await richPerson(dav);
    const { etag } = await fetchCard(dav, device, `${personId}.vcf`);

    const response = await dav.send(device, "DELETE", {
      headers: { "if-match": etag },
      url: dav.cardUrl(device, personId),
    });
    assert.equal(response.statusCode, 204);

    assert.equal(await personRow(personId), null);
    const card = await cardByHref(device.userId, `${personId}.vcf`);
    assert.ok(card?.deletedAt, "the card is a tombstone");
    const gone = await dav.send(device, "GET", { url: dav.cardUrl(device, personId) });
    assert.equal(gone.statusCode, 404);
    const writes = await prisma.carddavDeviceWrite.findMany({
      where: { deviceId: device.deviceId },
    });
    assert.deepEqual(
      writes.map((row) => row.kind),
      ["delete"],
    );
    const deleted = await prisma.syncChangeLog.count({
      where: { entityId: personId, operation: "delete", tableName: "people" },
    });
    assert.equal(deleted, 1, "the delete reaches the sync log");
  });

  it("answers 412 for a stale ETag and keeps the person", async () => {
    const { ctx, device, personId } = await richPerson(dav);
    const { etag } = await fetchCard(dav, device, `${personId}.vcf`);
    await updateContact(ctx, { patch: { headline: "Changed @Elsewhere" }, personId });
    await reconcileAddressBook(device.userId);

    const response = await dav.send(device, "DELETE", {
      headers: { "if-match": etag },
      url: dav.cardUrl(device, personId),
    });
    assert.equal(response.statusCode, 412);
    assert.ok(await personRow(personId), "the person stays");
    assert.equal((await cardByHref(device.userId, `${personId}.vcf`))?.deletedAt, null);
  });

  it("answers 412 when If-Match is missing and deletes when it is a wildcard", async () => {
    const { device, personId } = await richPerson(dav);
    const missing = await dav.send(device, "DELETE", {
      url: dav.cardUrl(device, personId),
    });
    assert.equal(missing.statusCode, 412);
    assert.ok(await personRow(personId));

    const wildcard = await dav.send(device, "DELETE", {
      headers: { "if-match": "*" },
      url: dav.cardUrl(device, personId),
    });
    assert.equal(wildcard.statusCode, 204);
    assert.equal(await personRow(personId), null);
  });

  it("answers 404 for a card that does not exist and 405 for a collection", async () => {
    const { device } = await dav.setup(["Ada"]);
    const missing = await dav.send(device, "DELETE", {
      headers: { "if-match": '"x"' },
      url: `${dav.bookUrl(device)}missing.vcf`,
    });
    assert.equal(missing.statusCode, 404);

    const collection = await dav.send(device, "DELETE", { url: dav.bookUrl(device) });
    assert.equal(collection.statusCode, 405);
    const upload = await dav.send(device, "PUT", {
      headers: { "content-type": "text/vcard" },
      payload: "BEGIN:VCARD\r\nEND:VCARD\r\n",
      url: dav.bookUrl(device),
    });
    assert.equal(upload.statusCode, 405);
  });

  it("refuses writes from a paused device with 503 and Retry-After, and still serves reads", async () => {
    const { device, personId } = await richPerson(dav);
    const { body, etag } = await fetchCard(dav, device, `${personId}.vcf`);
    await prisma.carddavDevice.update({
      data: { pausedAt: new Date() },
      where: { id: device.deviceId },
    });

    const edited = body.replace(TEL_LINE_PATTERN, "TEL:+420 700 000 777");
    const putAnswer = await put(dav, device, `${personId}.vcf`, edited, { "if-match": etag });
    assert.equal(putAnswer.statusCode, 503);
    assert.equal(putAnswer.headers["retry-after"], "3600");

    const deleteAnswer = await dav.send(device, "DELETE", {
      headers: { "if-match": etag },
      url: dav.cardUrl(device, personId),
    });
    assert.equal(deleteAnswer.statusCode, 503);
    assert.equal(deleteAnswer.headers["retry-after"], "3600");

    assert.ok(await personRow(personId), "nothing was deleted");
    const read = await dav.send(device, "GET", { url: dav.cardUrl(device, personId) });
    assert.equal(read.statusCode, 200);
  });

  it("pauses the device after more than 20 deletes and refuses the next one", async () => {
    const names = Array.from({ length: GUARD_DELETES + 1 }, (_, index) => `Bulk${index}`);
    const { device, personIds } = await dav.setup(names);

    const statuses: number[] = [];
    for (const personId of personIds) {
      const card = await dav.cardRecord(device, personId);
      const response = await dav.send(device, "DELETE", {
        headers: { "if-match": card.etag },
        url: dav.cardUrl(device, personId),
      });
      statuses.push(response.statusCode);
    }

    assert.deepEqual(
      statuses.slice(0, GUARD_DELETES),
      Array.from({ length: GUARD_DELETES }, () => 204),
    );
    assert.equal(statuses[GUARD_DELETES], 503, "the 22nd delete is refused");
    const row = await prisma.carddavDevice.findUniqueOrThrow({ where: { id: device.deviceId } });
    assert.ok(row.pausedAt, "the device is paused");
    const survivors = await prisma.people.count({ where: { id: { in: personIds } } });
    assert.equal(survivors, 1);
  });
});
