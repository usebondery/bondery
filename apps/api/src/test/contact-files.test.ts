/**
 * Contact files when object storage fails, and the nightly sweep that repairs what is left.
 * Needs a migrated Postgres. It runs in `test:api`.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import type { FastifyBaseLogger } from "fastify";
import sharp from "sharp";
import { createContact } from "../domains/contacts/create-contact.js";
import { deleteContact } from "../domains/contacts/delete-contact.js";
import { deleteContacts } from "../domains/contacts/delete-contacts.js";
import { mergeContacts } from "../domains/contacts/merge.js";
import { deleteContactPhoto, uploadContactPhoto } from "../domains/contacts/photo.js";
import { deleteUserWithTeardown } from "../lib/auth/delete-user.js";
import { provisionNewUser } from "../lib/auth/provision-new-user.js";
import { shutdownRedis } from "../lib/data/redis.js";
import { shutdownEmailTransporter } from "../lib/notifications/transporter.js";
import {
  AVATARS_BUCKET,
  LINKEDIN_LOGOS_BUCKET,
  resetStorageForTests,
  setStorageForTests,
} from "../lib/storage/get-storage.js";
import { runOrphanedFileSweep } from "../lib/storage/orphan-sweep.js";
import { withSyncedWrite } from "../lib/sync/synced-write.js";
import {
  assertSyncLogMatchesBootstrap,
  replaySyncLog,
} from "./assert-sync-log-matches-bootstrap.js";
import { loadTestEnv } from "./load-test-env.js";
import { createMemoryStorage } from "./memory-storage.js";

loadTestEnv();

const DAY_MS = 86_400_000;
const TOMORROW = new Date(Date.now() + DAY_MS);

const userIds: string[] = [];
let storage: ReturnType<typeof createMemoryStorage>;
let errors: string[];
let jpeg: Buffer;

const log = {
  error: (_details: unknown, message: string) => {
    errors.push(message);
  },
  info: () => undefined,
  warn: () => undefined,
} as unknown as FastifyBaseLogger;

async function newUser() {
  const id = randomUUID();
  const email = `contact-files-${id}@example.test`;
  await prisma.user.create({ data: { email, id, name: "Contact Files" } });
  userIds.push(id);
  await provisionNewUser({ email, name: "Contact Files", userId: id });
  return { ctx: { log, user: { email, id } }, email, id };
}

type TestUser = Awaited<ReturnType<typeof newUser>>;

async function newContactWithPhoto(user: TestUser, firstName: string): Promise<string> {
  const { data } = await createContact(user.ctx, { firstName });
  await uploadContactPhoto(user.ctx, data.personId, jpeg, "image/jpeg");
  return data.personId;
}

function avatarKey(user: TestUser, personId: string): string {
  return `${AVATARS_BUCKET}/${user.id}/${personId}.jpg`;
}

/** From now on every storage call fails, as when the storage server is down. */
function breakStorage(): void {
  const fail = async () => {
    throw new Error("storage is down");
  };
  setStorageForTests({ ...storage, delete: fail, get: fail, listKeys: fail, put: fail });
}

before(async () => {
  jpeg = await sharp({
    create: { background: "#aa3333", channels: 3, height: 8, width: 8 },
  })
    .jpeg()
    .toBuffer();
});

beforeEach(() => {
  storage = createMemoryStorage();
  setStorageForTests(storage);
  errors = [];
});

afterEach(() => {
  resetStorageForTests();
});

after(async () => {
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  // The account deletion uses Redis and the mail server. An open connection keeps the process alive.
  await shutdownRedis();
  await shutdownEmailTransporter();
});

describe("deleting while storage is down", () => {
  it("deletes one contact, records it for phones, and the sweep removes the photo", async () => {
    const user = await newUser();
    const personId = await newContactWithPhoto(user, "Ada");

    breakStorage();
    const { data } = await deleteContact(user.ctx, personId);

    assert.equal(data.deletedId, personId);
    assert.equal((await replaySyncLog(user.id)).get("people")?.has(personId), false);
    await assertSyncLogMatchesBootstrap(user.id);
    assert.equal(storage.objects.has(avatarKey(user, personId)), true);

    setStorageForTests(storage);
    await runOrphanedFileSweep(log, TOMORROW);
    assert.equal(storage.objects.has(avatarKey(user, personId)), false);
  });

  it("deletes several contacts and records each one for phones", async () => {
    const user = await newUser();
    const ids = [await newContactWithPhoto(user, "Ada"), await newContactWithPhoto(user, "Bea")];

    breakStorage();
    const { data } = await deleteContacts(user.ctx, ids);

    assert.equal(data.deletedCount, 2);
    await assertSyncLogMatchesBootstrap(user.id);
  });

  it("clears the photo flag", async () => {
    const user = await newUser();
    const personId = await newContactWithPhoto(user, "Ada");

    breakStorage();
    await deleteContactPhoto(user.ctx, personId);

    const person = await prisma.people.findUniqueOrThrow({ where: { id: personId } });
    assert.equal(person.hasAvatar, false);
  });

  it("deletes the account", async () => {
    const user = await newUser();
    await newContactWithPhoto(user, "Ada");

    breakStorage();
    await deleteUserWithTeardown({ email: user.email, id: user.id, name: "x" }, log);

    assert.equal(await prisma.user.count({ where: { id: user.id } }), 0);
  });
});

describe("photo changes while storage is down", () => {
  it("keeps the current photo when a new upload fails", async () => {
    const user = await newUser();
    const personId = await newContactWithPhoto(user, "Ada");
    const currentPhoto = storage.objects.get(avatarKey(user, personId));

    setStorageForTests({
      ...storage,
      put: async () => {
        throw new Error("storage is down");
      },
    });
    await assert.rejects(uploadContactPhoto(user.ctx, personId, jpeg, "image/jpeg"));

    assert.equal(storage.objects.get(avatarKey(user, personId)), currentPhoto);
  });

  it("refuses a merge that must copy a photo and leaves both contacts as they were", async () => {
    const user = await newUser();
    const left = await newContactWithPhoto(user, "Ada");
    const right = await newContactWithPhoto(user, "Bea");

    breakStorage();
    await assert.rejects(
      mergeContacts(user.ctx, {
        conflictResolutions: { avatar: "right", firstName: "right" },
        leftPersonId: left,
        rightPersonId: right,
      }),
    );

    const people = await prisma.people.findMany({ where: { id: { in: [left, right] } } });
    assert.deepEqual(new Set(people.map((person) => person.firstName)), new Set(["Ada", "Bea"]));
  });

  it("merges when only the old photo cannot be deleted", async () => {
    const user = await newUser();
    const left = await newContactWithPhoto(user, "Ada");
    const right = await newContactWithPhoto(user, "Bea");

    breakStorage();
    await mergeContacts(user.ctx, {
      conflictResolutions: { avatar: "left" },
      leftPersonId: left,
      rightPersonId: right,
    });

    assert.equal(await prisma.people.count({ where: { id: right } }), 0);
    await assertSyncLogMatchesBootstrap(user.id);
  });
});

describe("deleteContacts", () => {
  it("skips the own card and the contacts of another user", async () => {
    const user = await newUser();
    const other = await newUser();
    const own = await newContactWithPhoto(user, "Ada");
    const foreign = await newContactWithPhoto(other, "Bea");

    const { data } = await deleteContacts(user.ctx, [user.id, own, own, foreign]);

    assert.equal(data.deletedCount, 1);
    assert.equal(await prisma.people.count({ where: { id: { in: [user.id, foreign] } } }), 2);
    assert.equal(storage.objects.has(avatarKey(user, own)), false);
    assert.equal(storage.objects.has(avatarKey(other, foreign)), true);
  });
});

describe("deleting inside a caller's transaction", () => {
  it("keeps the photo when that transaction rolls back", async () => {
    const user = await newUser();
    const personId = await newContactWithPhoto(user, "Ada");

    await assert.rejects(
      withSyncedWrite(user.ctx, async (sw) => {
        await deleteContacts({ ...user.ctx, db: sw.db }, [personId]);
        throw new Error("later step failed");
      }),
    );

    assert.equal(storage.objects.has(avatarKey(user, personId)), true);
    assert.equal(await prisma.people.count({ where: { id: personId } }), 1);
  });
});

describe("runOrphanedFileSweep", () => {
  async function newUserWithFiles() {
    const user = await newUser();
    const personId = await newContactWithPhoto(user, "Ada");
    const linkedin = await prisma.peopleLinkedin.create({
      data: { personId, userId: user.id },
    });
    await prisma.peopleWorkHistory.create({
      data: {
        companyLinkedinId: "used-company",
        companyName: "Used",
        peopleLinkedinId: linkedin.id,
        userId: user.id,
      },
    });
    const usedLogo = `${user.id}/used-company.jpg`;
    const unusedLogo = `${user.id}/old-company.jpg`;
    const unusedAvatar = `${user.id}/${randomUUID()}.jpg`;
    await storage.put(LINKEDIN_LOGOS_BUCKET, usedLogo, jpeg);
    await storage.put(LINKEDIN_LOGOS_BUCKET, unusedLogo, jpeg);
    await storage.put(AVATARS_BUCKET, unusedAvatar, jpeg);
    return { personId, unusedAvatar, unusedLogo, usedLogo, user };
  }

  it("removes old unused files, also of deleted accounts, and keeps used ones", async () => {
    const { personId, unusedAvatar, unusedLogo, usedLogo, user } = await newUserWithFiles();
    const goneAccountFile = `${randomUUID()}/${randomUUID()}.jpg`;
    await storage.put(AVATARS_BUCKET, goneAccountFile, jpeg);
    await storage.put(AVATARS_BUCKET, "notes/readme.txt", jpeg);

    await runOrphanedFileSweep(log, TOMORROW);

    assert.deepEqual(
      new Set(storage.objects.keys()),
      new Set([
        avatarKey(user, personId),
        `${AVATARS_BUCKET}/notes/readme.txt`,
        `${LINKEDIN_LOGOS_BUCKET}/${usedLogo}`,
      ]),
    );
    assert.equal(storage.objects.has(`${AVATARS_BUCKET}/${unusedAvatar}`), false);
    assert.equal(storage.objects.has(`${LINKEDIN_LOGOS_BUCKET}/${unusedLogo}`), false);
  });

  it("keeps a new file whose row is not written yet", async () => {
    const { unusedAvatar } = await newUserWithFiles();

    await runOrphanedFileSweep(log);

    assert.equal(storage.objects.has(`${AVATARS_BUCKET}/${unusedAvatar}`), true);
  });

  it("deletes nothing when the database knows none of the owners", async () => {
    const key = `${randomUUID()}/${randomUUID()}.jpg`;
    await storage.put(AVATARS_BUCKET, key, jpeg);

    await runOrphanedFileSweep(log, TOMORROW);

    assert.equal(storage.objects.has(`${AVATARS_BUCKET}/${key}`), true);
    assert.equal(errors.length, 1);
  });
});
