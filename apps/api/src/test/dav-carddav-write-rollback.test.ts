import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import {
  getContactAvatarStoragePath,
  storeNormalizedAvatarFile,
} from "../lib/contacts/avatar-storage.js";
import { AVATARS_BUCKET, getStorage } from "../lib/storage/get-storage.js";
import { useDavHarness } from "./dav-route-harness.js";
import {
  cardByHref,
  fetchCard,
  IOS_CREATE_UID,
  iosCreateCard,
  personRow,
  put,
  richPerson,
  setLine,
} from "./dav-write-fixtures.js";

const FUNCTION_NAME = "carddav_test_fail_card_write";
const TRIGGER_NAME = "carddav_test_fail_card_write_trigger";

/**
 * Makes every insert or update of a `carddav_cards` row of one user fail, after the domain write
 * has run inside the same transaction. Other users, and other test files, are not affected.
 */
async function failCardWritesOf(userId: string): Promise<void> {
  await prisma.$executeRawUnsafe(`
    CREATE OR REPLACE FUNCTION ${FUNCTION_NAME}() RETURNS trigger AS $$
    BEGIN
      IF NEW.user_id = '${userId}'::uuid THEN
        RAISE EXCEPTION 'carddav test: forced card write failure';
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql`);
  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER ${TRIGGER_NAME}
    BEFORE INSERT OR UPDATE ON carddav_cards
    FOR EACH ROW EXECUTE FUNCTION ${FUNCTION_NAME}()`);
}

const POLL_ATTEMPTS = 50;
const POLL_INTERVAL_MS = 20;

/** The file removal starts after the commit and is not awaited, so the test polls for it. */
async function waitFor(done: () => Promise<boolean>): Promise<void> {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    if (await done()) {
      return;
    }
    await new Promise<void>((resolve) => {
      setTimeout(resolve, POLL_INTERVAL_MS);
    });
  }
  assert.fail("the avatar file was not removed after the commit");
}

async function restoreCardWrites(): Promise<void> {
  await prisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS ${TRIGGER_NAME} ON carddav_cards`);
  await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS ${FUNCTION_NAME}()`);
}

describe("a device write that fails after the domain write", () => {
  const dav = useDavHarness();

  before(restoreCardWrites);
  after(restoreCardWrites);

  it("rolls back the person edit, the card, the sync log and the guard row together", async () => {
    const { device, personId } = await richPerson(dav);
    const href = `${personId}.vcf`;
    const { body, etag } = await fetchCard(dav, device, href);
    const cardBefore = await dav.cardRecord(device, personId);
    const logBefore = await prisma.syncChangeLog.count({ where: { userId: device.userId } });

    await failCardWritesOf(device.userId);
    try {
      const edited = setLine(body, "TEL", "TEL:+420 700 000 123");
      const response = await put(dav, device, href, edited, { "if-match": etag });
      assert.equal(response.statusCode, 500);
    } finally {
      await restoreCardWrites();
    }

    const person = await personRow(personId);
    assert.equal(person?.phones[0]?.value, "777123456", "the phone change was rolled back");
    const cardAfter = await dav.cardRecord(device, personId);
    assert.equal(cardAfter.etag, cardBefore.etag);
    assert.equal(cardAfter.revision, cardBefore.revision);
    assert.equal(
      await prisma.syncChangeLog.count({ where: { userId: device.userId } }),
      logBefore,
      "no change-log row was left",
    );
    assert.equal(
      await prisma.carddavDeviceWrite.count({ where: { deviceId: device.deviceId } }),
      0,
      "no guard row was left",
    );
  });

  it("rolls back a created person when its card cannot be written", async () => {
    const { device } = await dav.setup(["Ada"]);
    const peopleBefore = await prisma.people.count({ where: { userId: device.userId } });

    await failCardWritesOf(device.userId);
    try {
      const response = await put(dav, device, `${IOS_CREATE_UID}.vcf`, iosCreateCard(), {
        "if-none-match": "*",
      });
      assert.equal(response.statusCode, 500);
    } finally {
      await restoreCardWrites();
    }

    assert.equal(await prisma.people.count({ where: { userId: device.userId } }), peopleBefore);
    assert.equal(await cardByHref(device.userId, `${IOS_CREATE_UID}.vcf`), null);
    assert.equal(
      await prisma.carddavDeviceWrite.count({ where: { deviceId: device.deviceId } }),
      0,
    );
  });

  it("keeps the person and its avatar file when a delete rolls back, and removes the file after a commit", async () => {
    const { device, personId } = await richPerson(dav);
    const { etag } = await fetchCard(dav, device, `${personId}.vcf`);
    await storeNormalizedAvatarFile(device.userId, personId, Buffer.from("avatar"));
    const path = getContactAvatarStoragePath(device.userId, personId);

    await failCardWritesOf(device.userId);
    try {
      const response = await dav.send(device, "DELETE", {
        headers: { "if-match": etag },
        url: dav.cardUrl(device, personId),
      });
      assert.equal(response.statusCode, 500);
    } finally {
      await restoreCardWrites();
    }

    assert.ok(await personRow(personId), "the person survived the rollback");
    assert.ok(await getStorage().get(AVATARS_BUCKET, path), "the avatar file survived");
    assert.equal(
      await prisma.carddavDeviceWrite.count({ where: { deviceId: device.deviceId } }),
      0,
    );

    const committed = await dav.send(device, "DELETE", {
      headers: { "if-match": etag },
      url: dav.cardUrl(device, personId),
    });
    assert.equal(committed.statusCode, 204);
    assert.equal(await personRow(personId), null);
    await waitFor(async () => (await getStorage().get(AVATARS_BUCKET, path)) === null);
  });
});
