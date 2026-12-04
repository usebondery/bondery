/**
 * Layer 2: the Outlook CSV reader turns an Outlook contacts export into prepared contacts.
 *
 * The committed fixture is a real export shape: two rows, one normal and one with the staff
 * directory name quirk (titles in the given-name slot, the whole name in the family slot).
 * Synthetic CSV strings, built in the test from made-up people, cover what the fixture does not:
 * other delimiters, date formats, empty rows, quoting, and unknown headers.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decodeContactFileBytes } from "@bondery/helpers/contact-file";
import { parseVCards, vCardToContactDraft } from "@bondery/vcard";
import { OUTLOOK_COLUMNS } from "../../lib/import/outlook-csv/columns.js";
import { isOutlookCsv, parseOutlookCsv } from "../../lib/import/outlook-csv/index.js";
import { emailValuesOf, loadUpload, phoneNumbersOf } from "./fixtures.js";
import { csvLine, csvText, headerLine, parseOne } from "./outlook-csv-builders.js";

const HEADERS_ERROR = /not an Outlook contacts export that Bondery can read.*Outlook on the web/u;

describe("outlook csv reader: committed fixture", () => {
  async function fixtureContacts() {
    const upload = await loadUpload("outlook/contacts.csv");
    const { text } = decodeContactFileBytes(upload.content);
    return parseOutlookCsv(text, null);
  }

  it("reads two valid contacts", async () => {
    const contacts = await fixtureContacts();

    assert.equal(contacts.length, 2);
    assert.ok(contacts.every((contact) => contact.isValid));
  });

  it("reads the normal row: name, work phone, emails and headline", async () => {
    const [first] = await fixtureContacts();
    assert.ok(first !== undefined);

    assert.equal(first.firstName, "Elena");
    assert.equal(first.lastName, "Parker");
    assert.deepEqual(phoneNumbersOf(first), ["+15550001001"]);
    assert.equal(first.phones[0]?.type, "work");
    assert.equal(first.phones[0]?.preferred, true);
    assert.deepEqual(emailValuesOf(first), [
      "elena.parker@example.test",
      "elena.parker.sample.im@example.test",
    ]);
    assert.equal(first.emails[0]?.preferred, true);
    assert.equal(first.emails[1]?.preferred, false);
    assert.equal(first.headline, "Product Manager");
  });

  it("repairs the staff directory name and drops the titles", async () => {
    const [, second] = await fixtureContacts();
    assert.ok(second !== undefined);

    assert.equal(second.firstName, "Theo");
    assert.equal(second.lastName, "Mářtin");
    assert.equal(second.middleName, null);
    assert.equal(second.headline, null, "Title and Suffix have no Bondery field");
    assert.deepEqual(emailValuesOf(second), ["theo.martin@example.test"]);
  });

  it("is recognized as an Outlook CSV", async () => {
    const { text } = decodeContactFileBytes((await loadUpload("outlook/contacts.csv")).content);
    assert.equal(isOutlookCsv(text), true);
  });

  it("does not take a Thunderbird CSV or a vCard for an Outlook CSV", async () => {
    const thunderbird = decodeContactFileBytes(
      (await loadUpload("thunderbird/contacts.csv")).content,
    );
    const vcard = decodeContactFileBytes((await loadUpload("seznam/contacts.vcf")).content);

    assert.equal(isOutlookCsv(thunderbird.text), false);
    assert.equal(isOutlookCsv(vcard.text), false);
  });
});

describe("outlook csv reader: delimiter and file shape", () => {
  it("reads a semicolon-separated file saved again by a Czech Excel", () => {
    const text = csvText(
      [{ "E-mail Address": "mira.voss@example.test", "First Name": "Mira", "Last Name": "Voss" }],
      ";",
    );
    const [contact] = parseOutlookCsv(text, null);

    assert.equal(contact?.firstName, "Mira");
    assert.equal(contact?.lastName, "Voss");
    assert.deepEqual(emailValuesOf(contact ?? { emails: [] }), ["mira.voss@example.test"]);
  });

  it("reads a file that starts with a byte order mark", () => {
    const text = `\uFEFF${csvText([{ "First Name": "Mira", "Last Name": "Voss" }])}`;
    const [contact] = parseOutlookCsv(text, null);

    assert.equal(contact?.firstName, "Mira");
  });

  it("skips rows and lines with no value", () => {
    const text = [
      headerLine(),
      csvLine({ "First Name": "Mira", "Last Name": "Voss" }),
      csvLine({}),
      "",
      csvLine({ "First Name": "Jonas", "Last Name": "Keller" }),
      csvLine({}),
      "",
    ].join("\r\n");
    const contacts = parseOutlookCsv(text, null);

    assert.deepEqual(
      contacts.map((contact) => contact.firstName),
      ["Mira", "Jonas"],
    );
  });

  it("keeps commas and line breaks inside quoted cells", () => {
    const contact = parseOne({
      "Business City": "Brno",
      "Business Street": "1 Main Street\nSuite 4",
      Company: "Voss, Keller and Partners",
      "First Name": "Mira",
      "Job Title": "Engineer",
      "Last Name": "Voss",
    });

    assert.equal(contact.headline, "Engineer @Voss, Keller and Partners");
    assert.equal(contact.addresses[0]?.addressLine1, "1 Main Street\nSuite 4");
    assert.equal(contact.addresses[0]?.type, "work");
  });

  it("flags a row with no first or last name as invalid and keeps it", () => {
    const contact = parseOne({ "E-mail Address": "nobody@example.test" });

    assert.equal(contact.isValid, false);
    assert.deepEqual(contact.issues, ["Missing first and last name"]);
  });
});

describe("outlook csv reader: headers", () => {
  it("fails with a message about English headings when the headers are unknown", () => {
    const text = "Vorname,Nachname,E-Mail\r\nMira,Voss,mira.voss@example.test";

    assert.throws(() => parseOutlookCsv(text, null), HEADERS_ERROR);
  });

  it("fails when a required column is missing", () => {
    const columns = OUTLOOK_COLUMNS.filter((column) => column !== "E-mail Address");
    const text = [columns.join(","), "Mira,Voss"].join("\r\n");

    assert.throws(() => parseOutlookCsv(text, null), HEADERS_ERROR);
  });

  it("fails when fewer than ten known columns are present", () => {
    const text = "First Name,Last Name,E-mail Address,Notes\r\nMira,Voss,mira.voss@example.test,hi";

    assert.throws(() => parseOutlookCsv(text, null), HEADERS_ERROR);
  });

  it("fails on an empty file", () => {
    assert.throws(() => parseOutlookCsv("", null), HEADERS_ERROR);
  });

  it("matches headers without regard to case and spacing", () => {
    const lowered = headerLine().toLowerCase().replaceAll(",", " , ");
    const text = `${lowered}\r\n${csvLine({ "First Name": "Mira", "Last Name": "Voss" })}`;
    const [contact] = parseOutlookCsv(text, null);

    assert.equal(contact?.firstName, "Mira");
  });
});

describe("outlook csv reader: dates", () => {
  it("reads a US M/D/YYYY birthday", () => {
    const contact = parseOne({ Birthday: "4/23/1990", "First Name": "Mira" });

    assert.deepEqual(contact.importantDates, [
      { date: "1990-04-23", note: null, type: "birthday" },
    ]);
  });

  it("reads a dotted D.M.YYYY birthday as day first", () => {
    const contact = parseOne({ Birthday: "23.4.1990", "First Name": "Mira" });

    assert.deepEqual(contact.importantDates, [
      { date: "1990-04-23", note: null, type: "birthday" },
    ]);
  });

  it("reads a dotted date written with spaces", () => {
    const contact = parseOne({ Birthday: "5. 6. 1985", "First Name": "Mira" });

    assert.equal(contact.importantDates?.[0]?.date, "1985-06-05");
  });

  it("reads an ISO date", () => {
    const contact = parseOne({ Birthday: "1990-04-23", "First Name": "Mira" });

    assert.equal(contact.importantDates?.[0]?.date, "1990-04-23");
  });

  it("reads a US slash date as month first even when both parts could be a day", () => {
    const contact = parseOne({ Birthday: "3/4/1990", "First Name": "Mira" });

    assert.equal(contact.importantDates?.[0]?.date, "1990-03-04");
  });

  it("treats the empty-date values Outlook writes as no date", () => {
    for (const empty of ["0/0/00", "0/0/0000", "1/1/1601", "1/1/4501", "", "not a date"]) {
      const contact = parseOne({ Anniversary: empty, Birthday: empty, "First Name": "Mira" });
      assert.equal(contact.importantDates, null, `"${empty}" must give no date`);
    }
  });

  it("rejects a day that does not exist", () => {
    const contact = parseOne({ Birthday: "2/31/1990", "First Name": "Mira" });

    assert.equal(contact.importantDates, null);
  });

  it("reads an anniversary as its own date type", () => {
    const contact = parseOne({
      Anniversary: "6/15/2015",
      Birthday: "4/23/1990",
      "First Name": "Mira",
    });

    assert.deepEqual(contact.importantDates, [
      { date: "1990-04-23", note: null, type: "birthday" },
      { date: "2015-06-15", note: null, type: "anniversary" },
    ]);
  });
});

describe("outlook csv reader: emails", () => {
  it("adds an email-shaped IMAddress that is new", () => {
    const contact = parseOne({
      "E-mail Address": "mira.voss@example.test",
      "First Name": "Mira",
      IMAddress: "mira.chat@example.test",
    });

    assert.deepEqual(emailValuesOf(contact), ["mira.voss@example.test", "mira.chat@example.test"]);
  });

  it("drops an IMAddress that repeats an email, whatever its case", () => {
    const contact = parseOne({
      "E-mail Address": "mira.voss@example.test",
      "First Name": "Mira",
      IMAddress: "Mira.Voss@Example.test",
    });

    assert.deepEqual(emailValuesOf(contact), ["mira.voss@example.test"]);
  });

  it("ignores an IMAddress that is not an email", () => {
    const contact = parseOne({ "First Name": "Mira", IMAddress: "skype:mira.voss" });

    assert.deepEqual(contact.emails, []);
  });

  it("keeps the three email columns in order and prefers the first", () => {
    const contact = parseOne({
      "E-mail 2 Address": "two@example.test",
      "E-mail 3 Address": "three@example.test",
      "E-mail Address": "one@example.test",
      "First Name": "Mira",
    });

    assert.deepEqual(emailValuesOf(contact), [
      "one@example.test",
      "two@example.test",
      "three@example.test",
    ]);
    assert.deepEqual(
      contact.emails.map((email) => email.preferred),
      [true, false, false],
    );
  });
});

describe("outlook csv reader: phones", () => {
  it("drops fax numbers and the assistant's phone", () => {
    const contact = parseOne({
      "Assistant's Phone": "+420 777 000 003",
      "Business Fax": "+420 777 000 001",
      "First Name": "Mira",
      "Home Fax": "+420 777 000 002",
      "Other Fax": "+420 777 000 004",
    });

    assert.deepEqual(contact.phones, []);
    assert.equal(contact.isValid, true, "a name is enough for a valid row");
  });

  it("types phones by column", () => {
    const contact = parseOne({
      "Business Phone": "+420 777 000 003",
      "First Name": "Mira",
      "Home Phone": "+420 777 000 002",
      "Mobile Phone": "+420 777 000 001",
      Pager: "+420 777 000 004",
    });

    assert.deepEqual(
      contact.phones.map((phone) => phone.type),
      ["mobile", "home", "work", "home"],
      "a pager takes the fallback type, because Bondery has no other type",
    );
  });

  it("marks the Primary Phone as preferred when it equals another phone", () => {
    const contact = parseOne({
      "Business Phone": "+420 777 000 003",
      "First Name": "Mira",
      "Mobile Phone": "+420 777 000 001",
      "Primary Phone": "+420777000003",
    });

    assert.equal(contact.phones.length, 2, "the duplicate is not added twice");
    assert.deepEqual(
      contact.phones.map((phone) => [phone.type, phone.preferred]),
      [
        ["mobile", false],
        ["work", true],
      ],
    );
  });

  it("adds a Primary Phone that no other column holds, as an untyped phone", () => {
    const contact = parseOne({
      "First Name": "Mira",
      "Mobile Phone": "+420 777 000 001",
      "Primary Phone": "+420 777 000 009",
    });

    assert.equal(contact.phones.length, 2);
    assert.equal(contact.phones[1]?.type, "home");
    assert.equal(contact.phones[0]?.preferred, true, "with no match the first phone is preferred");
  });

  it("splits a national number with the default country", () => {
    const contact = parseOne({ "First Name": "Mira", "Mobile Phone": "777 000 001" }, "CZ");

    assert.deepEqual(phoneNumbersOf(contact), ["+420777000001"]);
  });
});

describe("outlook csv reader: other columns", () => {
  it("builds addresses in home, business, other order and prefers the first", () => {
    const contact = parseOne({
      "Business City": "Brno",
      "Business Street": "2 Work Road",
      "First Name": "Mira",
      "Home City": "Praha",
      "Home Street": "1 Home Road",
      "Other City": "Plzen",
    });

    assert.deepEqual(
      contact.addresses.map((address) => [address.type, address.addressCity, address.preferred]),
      [
        ["home", "Praha", true],
        ["work", "Brno", false],
        ["other", "Plzen", false],
      ],
    );
    assert.ok(contact.addresses.every((address) => address.validity === "unverifiable"));
  });

  it("files a LinkedIn page as a handle and any other page as the website", () => {
    const contact = parseOne({
      "First Name": "Mira",
      "Personal Web Page": "https://www.linkedin.com/in/mira-voss",
      "Web Page": "https://example.test/mira",
    });

    assert.equal(contact.linkedin, "mira-voss");
    assert.equal(contact.website, "https://example.test/mira");
  });
});

describe("outlook csv reader: headline and names", () => {
  it("builds the same headline as the vCard reader", () => {
    const cases: [string, string][] = [
      ["Engineer", "Acme"],
      ["Engineer", ""],
      ["", "Acme"],
    ];
    for (const [title, company] of cases) {
      const csv = parseOne({ Company: company, "First Name": "Mira", "Job Title": title });
      const [entry] = parseVCards(
        [
          "BEGIN:VCARD",
          "VERSION:3.0",
          "N:Voss;Mira;;;",
          title ? `TITLE:${title}` : "",
          company ? `ORG:${company}` : "",
          "END:VCARD",
        ]
          .filter(Boolean)
          .join("\r\n"),
      );
      assert.ok(entry !== undefined);

      assert.equal(csv.headline, vCardToContactDraft(entry.card).headline, `${title}|${company}`);
    }
  });

  it("drops the columns that have no Bondery field", () => {
    const contact = parseOne({
      Department: "Research",
      "First Name": "Mira",
      Hobby: "Chess",
      Nickname: "Mi",
      Notes: "Met at a conference",
      Spouse: "Jonas",
      Title: "Dr.",
    });

    assert.equal(contact.headline, null);
    assert.equal(contact.avatarUri, null);
    assert.equal(contact.website, null);
    assert.equal(contact.firstName, "Mira");
  });

  it("repairs a directory name that arrives with a middle name", () => {
    const contact = parseOne({
      "First Name": "Ing.",
      "Last Name": "Jonas Keller",
      Suffix: "Ph.D.",
    });

    assert.equal(contact.firstName, "Jonas");
    assert.equal(contact.lastName, "Keller");
  });
});
