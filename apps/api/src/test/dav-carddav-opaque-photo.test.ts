import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prisma } from "@bondery/db";
import sharp from "sharp";
import { reconcileAddressBook } from "../lib/carddav/reconcile.js";
import { useDavHarness } from "./dav-route-harness.js";
import {
  cardByHref,
  fetchCard,
  groupCard,
  iosCreateCard,
  personRow,
  put,
  richPerson,
  setLine,
} from "./dav-write-fixtures.js";

const GROUP_UID = "A1B2C3D4-0000-4000-8000-000000000001";
const PHOTO_LINE_PATTERN = /^PHOTO[^\r\n]*(?<group1>\r?\n[ \t][^\r\n]*)*\r?\n/mu;

/** A small decodable JPEG, as a device would embed it. */
function jpegBytes(color: string): Promise<Buffer> {
  return sharp({ create: { background: color, channels: 3, height: 16, width: 16 } })
    .jpeg()
    .toBuffer();
}

function withPhoto(card: string, bytes: Buffer): string {
  return setLine(card, "PHOTO", `PHOTO;ENCODING=b;TYPE=JPEG:${bytes.toString("base64")}`);
}

describe("group cards", () => {
  const dav = useDavHarness();

  it("stores a group card byte for byte and serves it back", async () => {
    const { device, personIds } = await dav.setup(["Ada"]);
    const text = groupCard(GROUP_UID, [personIds[0] as string]);

    const created = await put(dav, device, `${GROUP_UID}.vcf`, text, { "if-none-match": "*" });
    assert.equal(created.statusCode, 201);
    assert.ok(created.headers["etag"]);

    const { body, etag } = await fetchCard(dav, device, `${GROUP_UID}.vcf`);
    assert.equal(body, text);
    assert.equal(etag, created.headers["etag"]);
    assert.equal(await prisma.group.count({ where: { userId: device.userId } }), 0);
    assert.equal(await prisma.people.count({ where: { myself: false, userId: device.userId } }), 1);
  });

  it("drops a control character from a group PUT and GET", async () => {
    const { device } = await dav.setup(["Ada"]);
    const dirty = groupCard(GROUP_UID).replace("FN:Family", `FN:Family${String.fromCharCode(1)}`);
    const created = await put(dav, device, `${GROUP_UID}.vcf`, dirty, { "if-none-match": "*" });
    assert.equal(created.statusCode, 201);
    const { body } = await fetchCard(dav, device, `${GROUP_UID}.vcf`);
    assert.equal(body.includes(String.fromCharCode(1)), false);
    assert.equal(body, groupCard(GROUP_UID));
  });

  it("edits with the current ETag, refuses a stale one, and deletes with If-Match", async () => {
    const { device } = await dav.setup(["Ada"]);
    const created = await put(dav, device, `${GROUP_UID}.vcf`, groupCard(GROUP_UID), {
      "if-none-match": "*",
    });
    const etag = created.headers["etag"] as string;

    const edited = groupCard(GROUP_UID, ["member-1"]);
    const updated = await put(dav, device, `${GROUP_UID}.vcf`, edited, { "if-match": etag });
    assert.equal(updated.statusCode, 204);

    const stale = await put(dav, device, `${GROUP_UID}.vcf`, edited, { "if-match": etag });
    assert.equal(stale.statusCode, 412);
    const missing = await put(dav, device, `${GROUP_UID}.vcf`, edited);
    assert.equal(missing.statusCode, 412);

    const current = updated.headers["etag"] as string;
    const removed = await dav.send(device, "DELETE", {
      headers: { "if-match": current },
      url: `${dav.bookUrl(device)}${GROUP_UID}.vcf`,
    });
    assert.equal(removed.statusCode, 204);
    assert.ok((await cardByHref(device.userId, `${GROUP_UID}.vcf`))?.deletedAt);
  });

  it("answers 409 when a group card would replace a person card", async () => {
    const { device, personIds } = await dav.setup(["Ada"]);
    const { etag } = await fetchCard(dav, device, `${personIds[0]}.vcf`);
    const response = await put(dav, device, `${personIds[0]}.vcf`, groupCard(GROUP_UID), {
      "if-match": etag,
    });
    assert.equal(response.statusCode, 409);
  });

  it("answers 409 when a person card would replace a group card", async () => {
    const { device } = await dav.setup(["Ada"]);
    const created = await put(dav, device, `${GROUP_UID}.vcf`, groupCard(GROUP_UID), {
      "if-none-match": "*",
    });
    const response = await put(dav, device, `${GROUP_UID}.vcf`, iosCreateCard(GROUP_UID), {
      "if-match": created.headers["etag"] as string,
    });
    assert.equal(response.statusCode, 409);
  });
});

describe("photos", () => {
  const dav = useDavHarness();

  it("turns a device photo into the Bondery avatar and keeps it when the device echoes it", async () => {
    const { device, personId } = await richPerson(dav);
    const { body, etag } = await fetchCard(dav, device, `${personId}.vcf`);
    const photo = withPhoto(body, await jpegBytes("red"));

    const response = await put(dav, device, `${personId}.vcf`, photo, { "if-match": etag });
    assert.equal(response.statusCode, 204);
    const stored = await personRow(personId);
    assert.equal(stored?.hasAvatar, true);
    assert.ok(stored?.avatarUpdatedAt);

    // The reconcile has folded the avatar version in, so the device fetches the photo it sent.
    const served = await fetchCard(dav, device, `${personId}.vcf`);
    assert.ok(served.body.includes("PHOTO"));
    const echo = await put(dav, device, `${personId}.vcf`, served.body, {
      "if-match": served.etag,
    });
    assert.equal(echo.statusCode, 204);
    const after = await personRow(personId);
    assert.equal(after?.avatarUpdatedAt?.getTime(), stored?.avatarUpdatedAt?.getTime());
  });

  it("removes the avatar when the card that had a photo comes back without one", async () => {
    const { device, personId } = await richPerson(dav);
    const first = await fetchCard(dav, device, `${personId}.vcf`);
    await put(dav, device, `${personId}.vcf`, withPhoto(first.body, await jpegBytes("blue")), {
      "if-match": first.etag,
    });
    await reconcileAddressBook(device.userId);
    const served = await fetchCard(dav, device, `${personId}.vcf`);
    assert.ok(served.body.includes("PHOTO"));

    const stripped = served.body.replace(PHOTO_LINE_PATTERN, "");
    const response = await put(dav, device, `${personId}.vcf`, stripped, {
      "if-match": served.etag,
    });
    assert.equal(response.statusCode, 204);
    assert.equal((await personRow(personId))?.hasAvatar, false);
  });

  it("answers 415 for bytes that are not an image and writes nothing", async () => {
    const { device, personId } = await richPerson(dav);
    const { body, etag } = await fetchCard(dav, device, `${personId}.vcf`);
    const fake = Buffer.from("this is not an image, whatever the type says");
    const edited = withPhoto(setLine(body, "TEL", "TEL:+420 700 000 888"), fake);

    const response = await put(dav, device, `${personId}.vcf`, edited, { "if-match": etag });
    assert.equal(response.statusCode, 415);
    const person = await personRow(personId);
    assert.equal(person?.hasAvatar, false);
    assert.equal(person?.phones[0]?.value, "777123456", "the other change was not applied");
  });
});
