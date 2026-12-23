/** The vCard export embeds the stored photo and sends no HTTP request. Needs a migrated Postgres. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, afterEach, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import sharp from "sharp";
import { createContact } from "../domains/contacts/create-contact.js";
import { uploadContactPhoto } from "../domains/contacts/photo.js";
import { provisionNewUser } from "../lib/auth/provision-new-user.js";
import { resetStorageForTests, setStorageForTests } from "../lib/storage/get-storage.js";
import { getContactVCardExport } from "../services/contacts/queries-detail.js";
import { loadTestEnv } from "./load-test-env.js";
import { createMemoryStorage } from "./memory-storage.js";

loadTestEnv();

const PHOTO_PATTERN = /\r\nPHOTO;ENCODING=b;TYPE=JPEG:\/9j\//u;
const FOLD_PATTERN = /\r\n[ \t]/gu;
const userId = randomUUID();
const ctx = { user: { email: `vcard-${userId}@example.test`, id: userId } };

async function exportCard(contactId: string): Promise<string> {
  return (await getContactVCardExport(ctx, contactId)).vcard.replace(FOLD_PATTERN, "");
}

before(async () => {
  await prisma.user.create({ data: { email: ctx.user.email, id: userId, name: "Export" } });
  await provisionNewUser({ email: ctx.user.email, name: "Export", userId });
});

afterEach(() => {
  resetStorageForTests();
});

after(async () => {
  await prisma.user.deleteMany({ where: { id: userId } });
  await prisma.$disconnect();
});

describe("contact vCard export", () => {
  it("embeds the stored photo", async () => {
    setStorageForTests(createMemoryStorage());
    const { data } = await createContact(ctx, { firstName: "Ada" });
    assert.doesNotMatch(await exportCard(data.personId), PHOTO_PATTERN);

    const jpeg = await sharp({
      create: { background: "#aa3333", channels: 3, height: 8, width: 8 },
    })
      .jpeg()
      .toBuffer();
    await uploadContactPhoto(ctx, data.personId, jpeg, "image/jpeg");
    assert.match(await exportCard(data.personId), PHOTO_PATTERN);
  });

  it("exports the card without a photo when storage fails", async () => {
    const storage = createMemoryStorage({ get: () => Promise.reject(new Error("down")) });
    setStorageForTests(storage);
    const { data } = await createContact(ctx, { firstName: "Grace" });
    await prisma.people.update({ data: { hasAvatar: true }, where: { id: data.personId } });
    const card = await exportCard(data.personId);
    assert.ok(card.includes("Grace"));
    assert.doesNotMatch(card, PHOTO_PATTERN);
  });
});
