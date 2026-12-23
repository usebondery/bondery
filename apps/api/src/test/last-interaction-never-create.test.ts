/**
 * Create, import and sign-up leave lastInteraction null unless the caller sends a date.
 * Needs a migrated Postgres.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { createContact } from "../domains/contacts/create-contact.js";
import { commitInstagramImport } from "../domains/import/instagram.js";
import { commitLinkedInImport } from "../domains/import/linkedin.js";
import { commitVCardImport } from "../domains/import/vcard.js";
import { provisionNewUser } from "../lib/auth/provision-new-user.js";
import { setGeocoderForTests } from "../lib/integrations/mapy.js";
import { parseInstagramExportUpload } from "../routes/import/instagram/parser.js";
import { parseLinkedInCsvUpload } from "../routes/import/linkedin/parser.js";
import { parseVCardUpload } from "../routes/import/vcard/parser.js";
import { loadUpload } from "./importers/fixtures.js";
import { createMemoryGeocoder, knownPlaces } from "./importers/geocoder.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const EXPLICIT_DATE = "2024-06-01T12:00:00.000Z";
const userIds: string[] = [];

async function newUser(): Promise<{ email: string; id: string }> {
  const id = randomUUID();
  const email = `lin-create-${id}@example.test`;
  await prisma.user.create({ data: { email, id, name: "Never" } });
  userIds.push(id);
  return { email, id };
}

after(async () => {
  setGeocoderForTests(null);
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("create and import leave lastInteraction empty", () => {
  it("createContact stores null without a date and keeps an explicit date", async () => {
    const user = await newUser();
    const ctx = { user };

    const empty = await createContact(ctx, { firstName: "Ada" });
    const emptyRow = await prisma.people.findFirstOrThrow({
      where: { id: empty.data.personId },
    });
    assert.equal(emptyRow.lastInteraction, null);
    assert.equal(empty.data.contact.lastInteraction, null);

    const dated = await createContact(ctx, {
      firstName: "Grace",
      lastInteraction: EXPLICIT_DATE,
    });
    const datedRow = await prisma.people.findFirstOrThrow({
      where: { id: dated.data.personId },
    });
    assert.equal(datedRow.lastInteraction?.toISOString(), EXPLICIT_DATE);
    assert.equal(dated.data.contact.lastInteraction, EXPLICIT_DATE);
  });

  it("linkedIn import stores null", async () => {
    const user = await newUser();
    const header = "First Name,Last Name,URL,Email Address,Company,Position,Connected On";
    const contacts = parseLinkedInCsvUpload([
      {
        content: Buffer.from(
          [
            header,
            "Ada,Lovelace,https://www.linkedin.com/in/ada-lovelace,ada@example.com,Analytical,Engineer,01/15/2024",
          ].join("\n"),
          "utf8",
        ),
        fileName: "Connections.csv",
      },
    ]);

    const result = await commitLinkedInImport({ user }, contacts);
    assert.equal(result.importedCount, 1);
    const rows = await prisma.people.findMany({ where: { myself: false, userId: user.id } });
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.lastInteraction, null);
  });

  it("instagram import stores null", async () => {
    const user = await newUser();
    const contacts = parseInstagramExportUpload(
      [await loadUpload("instagram/instagram-export.zip")],
      "mutual_following",
    );
    const result = await commitInstagramImport({ user }, contacts);
    assert.ok(result.importedCount > 0);
    const rows = await prisma.people.findMany({ where: { myself: false, userId: user.id } });
    assert.ok(rows.length > 0);
    assert.equal(
      rows.every((row) => row.lastInteraction === null),
      true,
    );
  });

  it("vCard import stores null", async () => {
    const user = await newUser();
    setGeocoderForTests(createMemoryGeocoder(await knownPlaces()));
    const card = "BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ada Test\r\nN:Test;Ada;;;\r\nEND:VCARD\r\n";
    const contacts = await parseVCardUpload([{ content: Buffer.from(card), fileName: "a.vcf" }]);
    const result = await commitVCardImport({ user }, contacts);
    assert.equal(result.importedCount, 1);
    const rows = await prisma.people.findMany({ where: { myself: false, userId: user.id } });
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.lastInteraction, null);
  });

  it("provisionNewUser stores null on the myself card", async () => {
    const user = await newUser();
    await provisionNewUser({ email: user.email, name: "Never User", userId: user.id });
    const myself = await prisma.people.findFirstOrThrow({
      where: { myself: true, userId: user.id },
    });
    assert.equal(myself.lastInteraction, null);
  });
});
