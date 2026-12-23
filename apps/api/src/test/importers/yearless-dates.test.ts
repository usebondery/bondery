/**
 * A date without a year survives Bondery's own `.vcf` export and import (ADR 0042).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Contact } from "@bondery/schemas";
import { commitVCardImport } from "../../domains/import/vcard.js";
import { generateVCard } from "../../lib/contacts/vcard.js";
import { parseVCardUpload } from "../../routes/import/vcard/parser.js";
import { createImportCtx, createImportDb } from "./memory-db.js";

const YEARLESS_BDAY_LINE = /^BDAY:--0229\r?$/mu;
const DATED_ANNIVERSARY_LINE = /^ANNIVERSARY:20100615\r?$/mu;

const USER_ID = "00000000-0000-4000-8000-000000000001";

const CONTACT = {
  addresses: [],
  emails: [],
  firstName: "Ada",
  lastName: "Lovelace",
  phones: [],
  updatedAt: "2026-01-01T00:00:00.000Z",
} as unknown as Contact;

function upload(text: string) {
  return { content: Buffer.from(text, "utf8"), fileName: "contacts.vcf" };
}

describe("vCard export and import of a date without a year", () => {
  it("writes --MMDD and reads it back without a year", async () => {
    const text = generateVCard(CONTACT, {
      importantDates: [
        { date: "1604-02-29", type: "birthday" },
        { date: "2010-06-15", type: "anniversary" },
      ],
    });

    assert.match(text, YEARLESS_BDAY_LINE);
    assert.match(text, DATED_ANNIVERSARY_LINE);
    const [contact] = await parseVCardUpload([upload(text)]);
    assert.deepEqual(contact?.importantDates, [
      { date: "1604-02-29", note: null, type: "birthday" },
      { date: "2010-06-15", note: null, type: "anniversary" },
    ]);
  });

  it("reads the anniversary that DAVx5 and Apple write as X-ABDATE", async () => {
    const [contact] = await parseVCardUpload([
      upload(
        "BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Ada Lovelace\r\nN:Lovelace;Ada;;;\r\nitem1.X-ABDATE:1604-05-17\r\nitem1.X-ABLabel:_$!<Anniversary>!$_\r\nEND:VCARD\r\n",
      ),
    ]);
    assert.deepEqual(contact?.importantDates, [
      { date: "1604-05-17", note: null, type: "anniversary" },
    ]);
  });

  it("stores no 1904 from an older Bondery export", async () => {
    const [contact] = await parseVCardUpload([
      upload(
        "BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ada Lovelace\r\nN:Lovelace;Ada;;;\r\nBDAY:19040423\r\nEND:VCARD\r\n",
      ),
    ]);
    assert.ok(contact);
    const db = createImportDb();

    await commitVCardImport(createImportCtx(USER_ID, db), [contact]);

    assert.deepEqual(
      db.importantDates.map((row) => (row["date"] as Date).toISOString().slice(0, 10)),
      ["1604-04-23"],
    );
  });
});
