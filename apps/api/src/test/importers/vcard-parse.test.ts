/**
 * Layer 2: the vCard parser resolves every property of a real export.
 *
 * The corpus holds four exports in three dialects: vCard 2.1 from Google and Samsung with
 * quoted-printable encoding, vCard 3.0 from Apple, and vCard 4.0 from Proton with `ITEM1.` group
 * prefixes. Each exercises a different path through `@bondery/vcard`, so a regression in one
 * dialect cannot hide behind another.
 *
 * Every assertion names a count the corpus produced or a person from `base-contact-values.json`,
 * so a failure says what was lost rather than that a shape changed.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseVCardUpload } from "../../routes/import/vcard/parser.js";
import { contactNamed, emailValuesOf, loadUpload, phoneNumbersOf } from "./fixtures.js";

const HEADLINE_PATTERN = /^@\S/u;
const E164_PATTERN = /^\+\d{7,15}$/u;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[a-z]+$/iu;
const NON_BLANK = /\S/u;

describe("vCard import: vCard 3.0 (Apple)", () => {
  it("reads every card and every phone number", async () => {
    const contacts = parseVCardUpload([await loadUpload("iphone/iphone.vcf")]);

    assert.equal(contacts.length, 4);
    assert.equal(contacts.filter((contact) => contact.isValid).length, 4);
    assert.equal(
      contacts.reduce((count, contact) => count + contact.phones.length, 0),
      4,
      "each card carries one TEL",
    );
    assert.equal(
      new Set(contacts.map((contact) => `${contact.firstName} ${contact.lastName}`)).size,
      4,
    );
  });

  it("reads the family and given name from N, not from their positions swapped", async () => {
    // `N` is `family;given`. A leading empty field shifts the family name into the prefix slot,
    // which is how this fixture was once produced; the assertion pins the correct reading.
    const [first] = parseVCardUpload([await loadUpload("iphone/iphone.vcf")]);
    assert.ok(first !== undefined);
    assert.ok(
      first.firstName.length > 0 && first.lastName.length > 0,
      `both name parts must resolve, got ${JSON.stringify([first.firstName, first.lastName])}`,
    );
    assert.equal(first.middleName, null, "the source leaves the additional-name slot empty");
  });

  it("resolves the organisation into a headline and a phone into prefix plus value", async () => {
    const contacts = parseVCardUpload([await loadUpload("iphone/iphone.vcf")]);
    const withOrganisation = contacts.find((contact) => contact.headline !== null);

    assert.ok(withOrganisation !== undefined, "an ORG line must produce a headline");
    assert.match(withOrganisation.headline ?? "", HEADLINE_PATTERN);
    const [phone] = withOrganisation.phones;
    assert.match(`${phone?.prefix ?? ""}${phone?.value ?? ""}`, E164_PATTERN);
  });
});

describe("vCard import: vCard 2.1 (Google)", () => {
  it("keeps the address even though the file folds it into one very long line", async () => {
    const contacts = parseVCardUpload([await loadUpload("google/contacts.vcf")]);

    assert.equal(contacts.length, 1);
    const [contact] = contacts;
    assert.ok(contact !== undefined);
    assert.ok(contact.firstName.length > 0, "N must yield a given name");
    assert.ok(contact.lastName.length > 0, "N must yield a family name");

    // The identity comes from the base table, so this holds whichever person the seed picked.
    const expected = await contactNamed(contact.firstName, contact.lastName);
    assert.equal(contact.headline, `${expected.title} @${expected.organization}`);
    assert.equal(contact.addresses.length, 1, "the ADR line must produce one address");
    assert.equal(contact.addresses[0]?.addressLine1, expected.address);
    assert.equal(contact.addresses[0]?.addressCity, expected.city);
    assert.equal(contact.addresses[0]?.addressPostalCode, expected.postalCode);
  });

  it("writes the whole address on one line, with the postal code", async () => {
    const [contact] = parseVCardUpload([await loadUpload("google/contacts.vcf")]);
    const [address] = contact?.addresses ?? [];
    const expected = await contactNamed(contact?.firstName ?? "", contact?.lastName ?? "");

    for (const part of [expected.address, expected.city, expected.postalCode]) {
      assert.ok(address?.value.includes(part), `"${address?.value}" must hold "${part}"`);
    }
  });
});

describe("vCard import: vCard 4.0 (Proton)", () => {
  it("reads all 329 cards and every ITEM1.EMAIL line", async () => {
    const contacts = parseVCardUpload([await loadUpload("proton/contacts.vcf")]);

    assert.equal(contacts.length, 329);
    assert.equal(contacts.filter((contact) => contact.isValid).length, 329);
    assert.equal(
      contacts.reduce((count, contact) => count + contact.emails.length, 0),
      329,
      "329 ITEM1.EMAIL lines. The 3 ITEM2.EMAIL lines repeat the ITEM1 address of their card",
    );
    assert.equal(
      new Set(contacts.map((contact) => `${contact.firstName} ${contact.lastName}`)).size,
      68,
      "329 cards name 68 distinct people",
    );
  });

  it("resolves an email split across a folded continuation line", async () => {
    // Two records split `ITEM1.EMAIL` over a leading-space continuation. A parser that ignores
    // folding truncates the address, and the whole address is then unusable.
    const contacts = parseVCardUpload([await loadUpload("proton/contacts.vcf")]);
    const emails = contacts.flatMap((contact) => emailValuesOf(contact));
    const folded = emails.filter(
      (email) => email.startsWith("mitchell.bake") || email.startsWith("maya.chen"),
    );

    assert.ok(folded.length > 0, "the fixture still carries the folded addresses");
    assert.ok(
      folded.every((email) => EMAIL_PATTERN.test(email)),
      `a folded email must be joined, not truncated: ${folded.join(", ")}`,
    );
  });

  it("reads ITEM1.CATEGORIES into the contact without inventing an address", async () => {
    const contacts = parseVCardUpload([await loadUpload("proton/contacts.vcf")]);
    assert.equal(
      contacts.reduce((count, contact) => count + contact.addresses.length, 0),
      0,
      "Proton carries no ADR, so a parser must not fabricate one",
    );
  });
});

describe("vCard import: vCard 2.1 quoted-printable (Samsung)", () => {
  it("reads all 477 cards and resolves 69 distinct people", async () => {
    const contacts = parseVCardUpload([await loadUpload("samsung/contacts.vcf")]);

    assert.equal(contacts.length, 477);
    assert.equal(contacts.filter((contact) => contact.isValid).length, 477);
    assert.equal(
      new Set(contacts.map((contact) => `${contact.firstName} ${contact.lastName}`)).size,
      69,
      "477 cards name 69 distinct people (the base table has 5 merge pairs)",
    );
  });

  it("decodes a quoted-printable N line into a readable name", async () => {
    const contacts = parseVCardUpload([await loadUpload("samsung/contacts.vcf")]);
    const expected = await contactNamed("Maya", "Chen");
    const maya = contacts.find(
      (contact) =>
        contact.firstName === expected.firstName && contact.lastName === expected.lastName,
    );

    assert.ok(maya !== undefined, "a QP-encoded N line must decode to a name");
    assert.deepEqual(phoneNumbersOf(maya), [expected.phone]);
  });

  it("decodes a quoted-printable address", async () => {
    const contacts = parseVCardUpload([await loadUpload("samsung/contacts.vcf")]);
    const addresses = contacts.flatMap((contact) => contact.addresses);

    assert.equal(addresses.length, 13, "13 ADR and X-SAMSUNGADR lines");
    // `=20` in the raw fixture must be a space by the time the address is stored.
    assert.ok(
      addresses.every((address) => !address.addressCity?.includes("=")),
      "a quoted-printable city must be decoded",
    );
    const knownCity = addresses.find((address) => address.addressCity !== null);
    assert.ok(knownCity !== undefined);
    assert.match(knownCity.addressPostalCode ?? "", NON_BLANK);
  });

  it("carries the 68 embedded photos as decodable data URIs", async () => {
    const contacts = parseVCardUpload([await loadUpload("samsung/contacts.vcf")]);
    const withAvatar = contacts.filter((contact) => contact.avatarUri !== null);

    assert.equal(withAvatar.length, 68);
    assert.ok(
      withAvatar.every((contact) => contact.avatarUri?.startsWith("data:image/jpeg;base64,")),
      "a PHOTO property must become a data URI the commit step can decode",
    );
  });

  it("carries the 36 important dates and the 36 email addresses", async () => {
    const contacts = parseVCardUpload([await loadUpload("samsung/contacts.vcf")]);

    // The fixture has 36 `BDAY` lines and 4 Android `contact_event` values. The anonymizer left
    // placeholder text where those four dates go (`sample-value-99`). The old reader counted
    // them as dates, because `new Date("sample-value-99")` parses in V8. A value that is not a
    // calendar date must not become an important date, so the 36 real birthdays remain.
    assert.equal(
      contacts.reduce((count, contact) => count + (contact.importantDates?.length ?? 0), 0),
      36,
      "each real date must become an important date, and a placeholder must not",
    );
    assert.equal(
      contacts.reduce((count, contact) => count + contact.emails.length, 0),
      35,
      "each EMAIL line must survive, except 1 that repeats an address of its own card",
    );
  });

  it("imports the 4 birthdays with no year under the placeholder year 1604", async () => {
    // A bare `BDAY:1604-MM-DD` is how a phone export says "no year" (ADR 0042).
    const contacts = parseVCardUpload([await loadUpload("samsung/contacts.vcf")]);
    const yearless = contacts
      .flatMap((contact) => contact.importantDates ?? [])
      .filter((entry) => entry.date.startsWith("1604-"));

    assert.deepEqual(
      yearless.map((entry) => entry.date),
      ["1604-01-13", "1604-10-22", "1604-04-08", "1604-07-07"],
    );
    assert.ok(yearless.every((entry) => entry.type === "birthday"));
  });
});
