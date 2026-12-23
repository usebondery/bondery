/**
 * Device photos against real Postgres and in-memory storage. Needs a migrated database. It runs
 * in `test:api`.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { prisma } from "@bondery/db";
import sharp from "sharp";
import { createContact } from "../../domains/contacts/create-contact.js";
import { getContactAvatarStoragePath } from "../contacts/avatar-storage.js";
import { AVATARS_BUCKET, getStorage } from "../storage/get-storage.js";
import {
  DevicePhotoError,
  devicePhotoMatchesStored,
  removeDevicePhoto,
  storeDevicePhoto,
  validateDevicePhoto,
} from "./device-photo.js";
import { newUser, registerReconcileTestHooks } from "./reconcile-test-helpers.js";

registerReconcileTestHooks();

const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];

async function image(format: "jpeg" | "png", width = 8, height = 8): Promise<Uint8Array> {
  const base = sharp({ create: { background: "#3366aa", channels: 3, height, width } });
  return new Uint8Array(await (format === "jpeg" ? base.jpeg() : base.png()).toBuffer());
}

async function newPerson() {
  const { ctx, id } = await newUser();
  const created = await createContact(ctx, { firstName: "Ada", lastName: "Lovelace" });
  return { personId: created.data.personId, userId: id };
}

async function storedAvatar(userId: string, personId: string): Promise<Buffer | null> {
  return getStorage().get(AVATARS_BUCKET, getContactAvatarStoragePath(userId, personId));
}

async function avatarLogRows(userId: string, personId: string): Promise<number> {
  return prisma.syncChangeLog.count({
    where: { entityId: personId, operation: "update", tableName: "people", userId },
  });
}

describe("device photo", () => {
  for (const format of ["jpeg", "png"] as const) {
    it(`turns a ${format} into the standard avatar and records the change`, async () => {
      const { personId, userId } = await newPerson();
      const rowsBefore = await avatarLogRows(userId, personId);
      // A large image proves the 512 px cap. The declared type is wrong on purpose.
      const bytes = await image(format, 1200, 800);

      const { avatarUpdatedAt } = await storeDevicePhoto(
        userId,
        personId,
        { bytes, mediaType: "image/gif" },
        { deviceId: "device-1" },
      );

      const person = await prisma.people.findFirstOrThrow({ where: { id: personId, userId } });
      assert.equal(person.hasAvatar, true);
      assert.equal(person.avatarUpdatedAt?.getTime(), avatarUpdatedAt.getTime());
      const stored = await storedAvatar(userId, personId);
      assert.ok(stored);
      assert.deepEqual([...stored.subarray(0, 3)], JPEG_SIGNATURE);
      const meta = await sharp(stored).metadata();
      assert.equal(meta.format, "jpeg");
      assert.equal(Math.max(meta.width ?? 0, meta.height ?? 0), 512);
      assert.ok((await avatarLogRows(userId, personId)) > rowsBefore, "sync_change_log has it");
    });
  }

  it("refuses bytes that are not an image, whatever the declared type", async () => {
    const { personId, userId } = await newPerson();
    const bytes = new TextEncoder().encode("<html>not an image at all</html>");

    await assert.rejects(
      storeDevicePhoto(userId, personId, { bytes, mediaType: "image/jpeg" }),
      (error: unknown) => error instanceof DevicePhotoError && error.status === 415,
    );

    const person = await prisma.people.findFirstOrThrow({ where: { id: personId, userId } });
    assert.equal(person.hasAvatar, false);
    assert.equal(await storedAvatar(userId, personId), null);
  });

  it("refuses an image header that does not decode", async () => {
    const { personId, userId } = await newPerson();
    const bytes = new Uint8Array([...JPEG_SIGNATURE, 0xe0, ...new Uint8Array(64).fill(0x41)]);

    await assert.rejects(
      storeDevicePhoto(userId, personId, { bytes, mediaType: "image/jpeg" }),
      (error: unknown) => error instanceof DevicePhotoError && error.status === 415,
    );
    assert.equal(await storedAvatar(userId, personId), null);
  });

  it("refuses an oversized photo with 413 before it reads the bytes", () => {
    const bytes = new Uint8Array(20 * 1024 * 1024);
    bytes.set(JPEG_SIGNATURE);

    assert.throws(
      () => validateDevicePhoto({ bytes, mediaType: "image/jpeg" }),
      (error: unknown) => error instanceof DevicePhotoError && error.status === 413,
    );
  });

  it("answers contact_not_found for a person of another user", async () => {
    const owner = await newPerson();
    const other = await newPerson();
    const bytes = await image("jpeg");

    await assert.rejects(
      storeDevicePhoto(other.userId, owner.personId, { bytes, mediaType: "image/jpeg" }),
      { code: "contact_not_found" },
    );
    assert.equal(await storedAvatar(owner.userId, owner.personId), null);
  });

  it("clears has_avatar, the file and the sync log entry on remove", async () => {
    const { personId, userId } = await newPerson();
    await storeDevicePhoto(userId, personId, {
      bytes: await image("jpeg"),
      mediaType: "image/jpeg",
    });
    const rowsBefore = await avatarLogRows(userId, personId);

    await removeDevicePhoto(userId, personId);

    const person = await prisma.people.findFirstOrThrow({ where: { id: personId, userId } });
    assert.equal(person.hasAvatar, false);
    assert.equal(person.avatarUpdatedAt, null);
    assert.equal(await storedAvatar(userId, personId), null);
    assert.ok((await avatarLogRows(userId, personId)) > rowsBefore);
  });

  it("does nothing when a person without an avatar loses a photo", async () => {
    const { personId, userId } = await newPerson();
    const rowsBefore = await avatarLogRows(userId, personId);

    await removeDevicePhoto(userId, personId);

    assert.equal(await avatarLogRows(userId, personId), rowsBefore);
  });

  it("recognizes the stored avatar when a device sends it back", async () => {
    const { personId, userId } = await newPerson();
    await storeDevicePhoto(userId, personId, {
      bytes: await image("png", 600, 600),
      mediaType: "image/png",
    });
    const stored = await storedAvatar(userId, personId);
    assert.ok(stored);

    assert.equal(
      await devicePhotoMatchesStored(userId, personId, {
        bytes: new Uint8Array(stored),
        mediaType: "image/jpeg",
      }),
      true,
    );
    assert.equal(
      await devicePhotoMatchesStored(userId, personId, {
        bytes: await image("jpeg"),
        mediaType: "image/jpeg",
      }),
      false,
    );
  });
});
