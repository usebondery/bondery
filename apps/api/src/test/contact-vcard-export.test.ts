/** The vCard export embeds the stored photo and sends no HTTP request. Needs a migrated Postgres. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { validateHeaderValue } from "node:http";
import { after, afterEach, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { exportContactsVcardRequestSchema, MAX_VCARD_EXPORT_CONTACTS } from "@bondery/schemas";
import sharp from "sharp";
import { createContact } from "../domains/contacts/create-contact.js";
import { uploadContactPhoto } from "../domains/contacts/photo.js";
import { provisionNewUser } from "../lib/auth/provision-new-user.js";
import { attachmentDisposition } from "../lib/platform/content-disposition.js";
import { resetStorageForTests, setStorageForTests } from "../lib/storage/get-storage.js";
import {
  getContactsVCardExport,
  getContactVCardExport,
} from "../services/contacts/vcard-export.js";
import { loadTestEnv } from "./load-test-env.js";
import { createMemoryStorage } from "./memory-storage.js";

loadTestEnv();

const PHOTO_PATTERN = /\r\nPHOTO;ENCODING=b;TYPE=JPEG:\/9j\//u;
const FOLD_PATTERN = /\r\n[ \t]/gu;
const NAME_PATTERN = /^FN:(?<name>.*)$/gmu;

function createContext() {
  const id = randomUUID();
  return { user: { email: `vcard-${id}@example.test`, id } };
}

const ctx = createContext();
const otherCtx = createContext();

function namesIn(vcard: string): (string | undefined)[] {
  return [...vcard.matchAll(NAME_PATTERN)].map((match) => match.groups?.["name"]?.trim());
}

async function exportCard(contactId: string): Promise<string> {
  return (await getContactVCardExport(ctx, contactId)).vcard.replace(FOLD_PATTERN, "");
}

before(async () => {
  for (const { user } of [ctx, otherCtx]) {
    await prisma.user.create({ data: { email: user.email, id: user.id, name: "Export" } });
    await provisionNewUser({ email: user.email, name: "Export", userId: user.id });
  }
});

afterEach(() => {
  resetStorageForTests();
});

after(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [ctx.user.id, otherCtx.user.id] } } });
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

describe("vCard export of several contacts", () => {
  async function createPerson(owner: typeof ctx, firstName: string): Promise<string> {
    return (await createContact(owner, { firstName })).data.personId;
  }

  it("puts one card for each person in the file, in the order of the ids", async () => {
    const ada = await createPerson(ctx, "Ada");
    const grace = await createPerson(ctx, "Grace");
    const { filename, vcard } = await getContactsVCardExport(ctx, [grace, ada, grace]);
    assert.deepEqual(namesIn(vcard), ["Grace", "Ada"]);
    assert.equal(vcard.match(/^END:VCARD\r$/gmu)?.length, 2);
    assert.equal(filename, "contacts.vcf");
  });

  it("keeps the dates, tags and email of each person on their own card", async () => {
    const ada = await createPerson(ctx, "Ada");
    const grace = await createPerson(ctx, "Grace");
    const { id: userId } = ctx.user;
    const tag = await prisma.tag.create({ data: { label: `Navy ${randomUUID()}`, userId } });
    await prisma.peopleTag.create({ data: { personId: grace, tagId: tag.id, userId } });
    await prisma.peopleImportantDate.create({
      data: { date: new Date("1815-12-10"), personId: ada, type: "birthday", userId },
    });

    const { vcard } = await getContactsVCardExport(ctx, [ada, grace]);
    const [adaCard = "", graceCard = ""] = vcard.replace(FOLD_PATTERN, "").split("END:VCARD");
    assert.ok(adaCard.includes("18151210"));
    assert.ok(!adaCard.includes("CATEGORIES"));
    assert.ok(graceCard.includes(tag.label));
    assert.ok(!graceCard.includes("BDAY"));
  });

  it("never exports a contact of another user", async () => {
    const mine = await createPerson(ctx, "Mine");
    const theirs = await createPerson(otherCtx, "Theirs");
    const { vcard } = await getContactsVCardExport(ctx, [theirs, mine]);
    assert.deepEqual(namesIn(vcard), ["Mine"]);
    await assert.rejects(getContactsVCardExport(ctx, [theirs]), { code: "contact_not_found" });
  });

  it("accepts 1 to 50 ids", () => {
    const parse = (count: number) =>
      exportContactsVcardRequestSchema.safeParse({
        ids: Array.from({ length: count }, () => randomUUID()),
      }).success;
    assert.equal(parse(MAX_VCARD_EXPORT_CONTACTS), true);
    assert.equal(parse(MAX_VCARD_EXPORT_CONTACTS + 1), false);
    assert.equal(parse(0), false);
  });
});

describe("attachmentDisposition", () => {
  it("writes any name as a valid header", () => {
    assert.equal(
      attachmentDisposition("Karel_Čapek.vcf"),
      "attachment; filename=\"Karel__apek.vcf\"; filename*=UTF-8''Karel_%C4%8Capek.vcf",
    );
    for (const name of ["Олена.vcf", 'A"B\r\nX: y.vcf']) {
      assert.doesNotThrow(() =>
        validateHeaderValue("Content-Disposition", attachmentDisposition(name)),
      );
    }
  });
});
