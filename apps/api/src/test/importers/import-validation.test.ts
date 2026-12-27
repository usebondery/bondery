/**
 * Layer 2: an imported value passes the same check as a value typed by hand, or it is dropped.
 *
 * The inline files copy the shapes of a real Seznam export. Seznam validates nothing a user types,
 * so its file holds `TEL:22`, `TEL:777777`, a 15-digit phone, `URL:web` and `URL:web.`. Every
 * source reads through the shared builders, so the same rules are proved for a vCard, an Outlook
 * CSV and a Thunderbird CSV. The people are made up.
 */
import assert from "node:assert/strict";
import { after, beforeEach, describe, it } from "node:test";
import type { VCardSourceId } from "@bondery/schemas";
import { CONTACT_FIELD_MAX_LENGTHS } from "@bondery/schemas";
import Fastify from "fastify";
import { commitVCardImport } from "../../domains/import/vcard.js";
import { setGeocoderForTests } from "../../lib/integrations/mapy.js";
import { parseThunderbirdCsvUpload } from "../../routes/import/thunderbird/parser.js";
import { parseVCardUploadResult } from "../../routes/import/vcard/parser.js";
import { loadTestEnv } from "../load-test-env.js";
import { emailValuesOf, phoneNumbersOf } from "./fixtures.js";
import { createOfflineGeocoder } from "./geocoder.js";
import { createImportCtx, createImportDb } from "./memory-db.js";
import { csvText, type Row } from "./outlook-csv-builders.js";

loadTestEnv();

const USER_ID = "0192f2a0-0000-7000-8000-00000000u001";

/** The shape of the two cards in the maintainer's Seznam export, with made-up values. */
const SEZNAM_JUNK_FILE = [
  "BEGIN:VCARD",
  "VERSION:4.0",
  "FN:nekdo",
  "N:nekdo;;;",
  "URL:web",
  "TEL:777777",
  "EMAIL:masil@example.cz",
  "END:VCARD",
  "BEGIN:VCARD",
  "VERSION:4.0",
  "FN:jmeno prijmeni someone anonym",
  "N:anonym;jmeno prijmeni someone;;",
  "URL:web.",
  "ORG:otasdkfjalskdfj organizace",
  "TITLE:pozice",
  "TEL:+420 777777777",
  "TEL:777777777777777",
  "TEL:22",
  "EMAIL:ilsndfds@example.cz",
  "EMAIL:not-an-address",
  "END:VCARD",
].join("\r\n");

function vcardUpload(text: string) {
  return [{ content: Buffer.from(text, "utf8"), fileName: "contacts.vcf" }];
}

function csvUpload(text: string) {
  return [{ content: Buffer.from(text, "utf8"), fileName: "contacts.csv" }];
}

beforeEach(() => {
  setGeocoderForTests(createOfflineGeocoder());
});

after(() => {
  setGeocoderForTests(null);
});

describe("import validation: vCard with the shapes of a Seznam export", () => {
  it("drops every phone, website and email that fails the check of a hand-typed value", async () => {
    const { contacts } = await parseVCardUploadResult(vcardUpload(SEZNAM_JUNK_FILE), "CZ");
    const [first, second] = contacts;

    assert.ok(first !== undefined && second !== undefined);
    assert.deepEqual(phoneNumbersOf(first), []);
    assert.equal(first.website, null);
    assert.deepEqual(emailValuesOf(first), ["masil@example.cz"]);

    assert.deepEqual(phoneNumbersOf(second), ["+420777777777"]);
    assert.equal(second.website, null);
    assert.deepEqual(emailValuesOf(second), ["ilsndfds@example.cz"]);
  });

  it("drops a bare number when the user has no default country", async () => {
    const text = SEZNAM_JUNK_FILE.replace("TEL:777777\r\n", "TEL:777777777\r\n");
    const { contacts } = await parseVCardUploadResult(vcardUpload(text), null);

    assert.deepEqual(phoneNumbersOf(contacts[0] ?? { phones: [] }), []);
    assert.deepEqual(phoneNumbersOf(contacts[1] ?? { phones: [] }), ["+420777777777"]);
  });

  it("accepts a national number, a number with the calling code and a 00 number", async () => {
    const text = [
      "BEGIN:VCARD",
      "VERSION:4.0",
      "FN:Jan Novak",
      "TEL:777777777",
      "TEL:+420 777 888 999",
      "TEL:00420777111222",
      "TEL:420777333444",
      "END:VCARD",
    ].join("\r\n");
    const { contacts } = await parseVCardUploadResult(vcardUpload(text), "CZ");

    assert.deepEqual(phoneNumbersOf(contacts[0] ?? { phones: [] }), [
      "+420777777777",
      "+420777888999",
      "+420777111222",
      "+420777333444",
    ]);
  });
});

describe("import validation: the source hint and the Seznam name", () => {
  const names = async (source: VCardSourceId | null) => {
    const { contacts } = await parseVCardUploadResult(vcardUpload(SEZNAM_JUNK_FILE), "CZ", source);
    return contacts.map((contact) => ({
      first: contact.firstName,
      last: contact.lastName,
      middle: contact.middleName,
    }));
  };

  it("splits a multi-word name by parseFullName and makes a one-word name the first name", async () => {
    assert.deepEqual(await names("seznam"), [
      { first: "nekdo", last: "", middle: null },
      { first: "jmeno", last: "anonym", middle: "prijmeni someone" },
    ]);
  });

  it("keeps the N-based result with no hint or with another source", async () => {
    const expected = [
      { first: "", last: "nekdo", middle: null },
      { first: "jmeno prijmeni someone", last: "anonym", middle: null },
    ];

    assert.deepEqual(await names(null), expected);
    assert.deepEqual(await names("google"), expected);
  });

  it("does not use the hint for a CSV", async () => {
    const text = csvText([{ "First Name": "Ada", "Last Name": "Lovelace" }]);
    const { contacts } = await parseVCardUploadResult(csvUpload(text), null, "seznam");

    assert.equal(contacts[0]?.firstName, "Ada");
    assert.equal(contacts[0]?.lastName, "Lovelace");
  });
});

describe("import validation: Outlook CSV", () => {
  const row: Row = {
    "Business Phone": "777777777777777",
    "E-mail 2 Address": "ada@example.com",
    "E-mail Address": "nobody",
    "First Name": "Ada",
    "Home Phone": "777777",
    "Last Name": "Lovelace",
    "Mobile Phone": "22",
    "Other Phone": "+420 777 777 777",
    "Personal Web Page": "web",
    "Web Page": "web.",
  };

  it("drops junk phones, websites and emails", async () => {
    const { contacts } = await parseVCardUploadResult(csvUpload(csvText([row])), "CZ");
    const [contact] = contacts;

    assert.ok(contact !== undefined);
    assert.deepEqual(phoneNumbersOf(contact), ["+420777777777"]);
    assert.equal(contact.website, null);
    assert.deepEqual(emailValuesOf(contact), ["ada@example.com"]);
  });

  it("keeps a phone only when it has a default country or an explicit +", async () => {
    const national: Row = { "First Name": "Ada", "Mobile Phone": "777777777" };
    const { contacts } = await parseVCardUploadResult(csvUpload(csvText([national])), null);

    assert.deepEqual(contacts[0]?.phones, []);
  });

  it("files a LinkedIn page as a handle and keeps a valid website", async () => {
    const withPages: Row = {
      "First Name": "Ada",
      "Personal Web Page": "https://www.linkedin.com/in/ada-lovelace/",
      "Web Page": "web.",
    };
    const { contacts } = await parseVCardUploadResult(csvUpload(csvText([withPages])), null);

    assert.equal(contacts[0]?.linkedin, "ada-lovelace");
    assert.equal(contacts[0]?.website, null);
  });
});

describe("import validation: Thunderbird CSV", () => {
  const HEADER =
    "First Name,Last Name,Display Name,Nickname,Primary Email,Secondary Email,Screen Name,Work Phone,Home Phone,Fax Number,Pager Number,Mobile Number,Home Address,Home Address 2,Home City,Home State,Home ZipCode,Home Country,Work Address,Work Address 2,Work City,Work State,Work ZipCode,Work Country,Job Title,Department,Organization,Web Page 1,Web Page 2,Birth Year,Birth Month,Birth Day,Custom 1,Custom 2,Custom 3,Custom 4,Notes";
  const headers = HEADER.split(",");

  function line(values: Record<string, string>): string {
    return headers.map((header) => values[header] ?? "").join(",");
  }

  it("drops junk phones and websites and keeps valid ones", async () => {
    const text = [
      HEADER,
      line({
        "First Name": "Ada",
        "Home Phone": "777777",
        "Last Name": "Lovelace",
        "Mobile Number": "22",
        "Web Page 1": "web.",
        "Web Page 2": "example.com",
        "Work Phone": "+420 777 777 777",
      }),
    ].join("\n");
    const [contact] = await parseThunderbirdCsvUpload(
      [{ content: Buffer.from(text, "utf8"), fileName: "contacts.csv" }],
      "CZ",
    );

    assert.ok(contact !== undefined);
    assert.deepEqual(phoneNumbersOf(contact), ["+420777777777"]);
    assert.equal(contact.website, "https://example.com/");
  });
});

describe("import validation: text limits", () => {
  const { firstName, headline, lastName, middleName } = CONTACT_FIELD_MAX_LENGTHS;
  const LONG = "A".repeat(Math.max(firstName, headline, lastName, middleName) + 1);

  it("cuts the names and the headline of a vCard to the length of a typed value", async () => {
    const text = [
      "BEGIN:VCARD",
      "VERSION:4.0",
      `FN:${LONG}`,
      `N:${LONG};${LONG};${LONG};;`,
      `TITLE:${LONG}`,
      "END:VCARD",
    ].join("\r\n");
    const [contact] = (await parseVCardUploadResult(vcardUpload(text))).contacts;

    assert.ok(contact !== undefined);
    assert.equal(contact.firstName.length, firstName);
    assert.equal(contact.lastName.length, lastName);
    assert.equal(contact.middleName?.length, middleName);
    assert.equal(contact.headline?.length, headline);
    assert.equal(contact.isValid, true);
  });

  it("cuts the names and the headline of a CSV row", async () => {
    const text = csvText([
      {
        "First Name": LONG,
        "Job Title": LONG,
        "Last Name": LONG,
        "Middle Name": LONG,
      },
    ]);
    const [contact] = (await parseVCardUploadResult(csvUpload(text))).contacts;

    assert.ok(contact !== undefined);
    assert.equal(contact.firstName.length, firstName);
    assert.equal(contact.lastName.length, lastName);
    assert.equal(contact.middleName?.length, middleName);
    assert.equal(contact.headline?.length, headline);
  });

  it("does not cut a surrogate pair in half", async () => {
    const emoji = "\u{1F600}";
    const text = csvText([
      { "First Name": `${"B".repeat(firstName - 1)}${emoji}`, "Last Name": "X" },
    ]);
    const [contact] = (await parseVCardUploadResult(csvUpload(text))).contacts;

    assert.equal(contact?.firstName, "B".repeat(firstName - 1));
  });

  it("leaves a value at the limit and a short value as they are", async () => {
    const exact = "C".repeat(firstName);
    const text = csvText([{ "First Name": exact, "Job Title": "Engineer", "Last Name": "Short" }]);
    const [contact] = (await parseVCardUploadResult(csvUpload(text))).contacts;

    assert.equal(contact?.firstName, exact);
    assert.equal(contact?.lastName, "Short");
    assert.equal(contact?.headline, "Engineer");
  });

  it("cuts the values of a commit request that did not come from a parse", async () => {
    const text = csvText([{ "First Name": "Ada", "Last Name": "Lovelace" }]);
    const [contact] = (await parseVCardUploadResult(csvUpload(text))).contacts;
    assert.ok(contact !== undefined);
    const db = createImportDb();

    await commitVCardImport(createImportCtx(USER_ID, db), [
      { ...contact, firstName: LONG, headline: LONG, lastName: LONG, middleName: LONG },
    ]);

    const [person] = db.peopleRows.filter((row) => row.myself !== true);
    assert.equal(String(person?.firstName).length, firstName);
    assert.equal(String(person?.lastName).length, lastName);
    assert.equal(String(person?.middleName).length, middleName);
    assert.equal(String(person?.headline).length, headline);
  });
});

describe("import validation: the parse request reads the source field", () => {
  async function readThroughFastify(form: FormData) {
    const { readParseUpload } = await import("../../routes/import/vcard/parse-upload.js");
    const { default: multipart } = await import("@fastify/multipart");
    const app = Fastify({ logger: false });
    await app.register(multipart, { limits: { fileSize: 1024 * 1024 } });
    app.post("/parse", async (request) => {
      const { files, source } = await readParseUpload(request);
      return { fileNames: files.map((file) => file.fileName), source };
    });
    const address = await app.listen({ host: "127.0.0.1", port: 0 });
    try {
      const response = await fetch(`${address}/parse`, { body: form, method: "POST" });
      return (await response.json()) as { fileNames: string[]; source: string | null };
    } finally {
      await app.close();
    }
  }

  function formWith(source: string | null, order: "after" | "before"): FormData {
    const form = new FormData();
    const file = () => form.append("files", new Blob(["BEGIN:VCARD"]), "contacts.vcf");
    if (order === "after") {
      file();
    }
    if (source !== null) {
      form.append("source", source);
    }
    if (order === "before") {
      file();
    }
    return form;
  }

  it("reads a known source sent before or after the files", async () => {
    for (const order of ["before", "after"] as const) {
      const result = await readThroughFastify(formWith("seznam", order));
      assert.deepEqual(result, { fileNames: ["contacts.vcf"], source: "seznam" }, order);
    }
  });

  it("treats a missing or unknown source as no hint, not as an error", async () => {
    for (const source of [null, "", "nope", "SEZNAM", "x".repeat(500)]) {
      const result = await readThroughFastify(formWith(source, "before"));
      assert.deepEqual(result, { fileNames: ["contacts.vcf"], source: null }, String(source));
    }
  });
});
