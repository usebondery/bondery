import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { stripNameTitles } from "@bondery/helpers/name";
import { parseDeviceCard } from "#carddav-parse.js";
import { vCardToContactDraft } from "#contact-mapping.js";
import { parseVCard } from "#parse.js";
import { loadFixtureCards } from "#sample-files.fixtures.js";

const NON_ASCII_RE = /\P{ASCII}/u;
const REPLACEMENT_CHARACTER = "�";
const WHITESPACE_RE = /\s+/u;
const UID = "urn:uuid:0192f0aa-0000-7000-8000-000000000002";

function card(...lines: string[]): string {
  return `${["BEGIN:VCARD", "VERSION:3.0", ...lines, "END:VCARD"].join("\r\n")}\r\n`;
}

/** A card in the staff-directory shape: titles in the given slot, the full name in the family slot. */
const DIRECTORY_CARD = card(
  `UID:${UID}`,
  "N:Jan Novak;MSc;;Bc.;Ph. D.",
  "FN:Bc. Jan Novak, MSc, Ph.D.",
);

function isTitleOnly(value: string): boolean {
  return value.trim() !== "" && stripNameTitles(value) === "";
}

describe("vCardToContactDraft name repair", () => {
  it("repairs the directory name in the import draft", () => {
    const draft = vCardToContactDraft(parseVCard(DIRECTORY_CARD).card);

    assert.equal(draft.firstName, "Jan");
    assert.equal(draft.lastName, "Novak");
    assert.equal(draft.middleName, null);
  });

  it("does not change a normal name", () => {
    const draft = vCardToContactDraft(
      parseVCard(card("N:Novak;Jan;Petr;;", "FN:Jan Petr Novak")).card,
    );

    assert.equal(draft.firstName, "Jan");
    assert.equal(draft.middleName, "Petr");
    assert.equal(draft.lastName, "Novak");
  });

  it("does not change a card that has only a display name", () => {
    const draft = vCardToContactDraft(parseVCard(card("FN:Jan Novak")).card);

    assert.equal(draft.firstName, "Jan");
    assert.equal(draft.lastName, "Novak");
  });

  it("keeps a given name that looks like a title when the card has no title affixes", () => {
    // Google and iPhone write `N:Li;Ma;;;`. `Ma` is a real given name.
    const draft = vCardToContactDraft(parseVCard(card("N:Li;Ma;;;")).card);

    assert.equal(draft.firstName, "Ma");
    assert.equal(draft.lastName, "Li");
  });

  it("keeps a title-like given name when the display name does not confirm a repair", () => {
    const draft = vCardToContactDraft(parseVCard(card("N:Li;Ma;;;", "FN:Ma Li")).card);

    assert.equal(draft.firstName, "Ma");
    assert.equal(draft.lastName, "Li");
  });

  it("erases a title in the given slot when the card has a title suffix", () => {
    const draft = vCardToContactDraft(parseVCard(card("N:Novak;MSc;;;Ph.D.")).card);

    assert.equal(draft.firstName, "");
    assert.equal(draft.lastName, "Novak");
  });

  it("erases a title in the given slot when the card has a title prefix", () => {
    const draft = vCardToContactDraft(parseVCard(card("N:Novak;MSc;;Bc.;")).card);

    assert.equal(draft.firstName, "");
    assert.equal(draft.lastName, "Novak");
  });

  it("repairs a directory name whose family slot holds the full name and a spaced Ph. D.", () => {
    const draft = vCardToContactDraft(
      parseVCard(card("N:Jan Novak;Ph. D.;;;", "FN:Jan Novak, Ph. D.")).card,
    );

    assert.equal(draft.firstName, "Jan");
    assert.equal(draft.lastName, "Novak");
  });

  it("gives null for the last name when the name has none", () => {
    const draft = vCardToContactDraft(parseVCard(card("N:;Jan;;;", "FN:Jan")).card);

    assert.equal(draft.firstName, "Jan");
    assert.equal(draft.lastName, null);
  });
});

describe("cardDAV parsing keeps the name as the device wrote it", () => {
  it("does not repair a directory name", () => {
    const result = parseDeviceCard(DIRECTORY_CARD);

    assert.equal(result.kind, "person");
    if (result.kind !== "person") {
      throw new Error("not a person");
    }
    assert.deepEqual(result.projection.name, { first: "MSc", last: "Jan Novak", middle: "" });
  });
});

describe("outlook fixture", () => {
  it("parses the decoded card with its quirks", async () => {
    const [entry] = await loadFixtureCards("outlook/contacts.vcf");
    assert.ok(entry);
    const names = entry.card.name;
    assert.ok(names);

    assert.equal(entry.raw.version, "2.1");
    assert.equal(names.familyNames.length, 1);
    assert.equal(names.givenNames.length, 1);
    assert.ok(names.honorificSuffixes.length > 0);
    assert.ok(names.honorificPrefixes.length > 0);
    assert.match(names.familyNames.join(" "), NON_ASCII_RE);
    assert.equal(entry.card.fullName.includes(REPLACEMENT_CHARACTER), false);

    const customNames = entry.card.customProperties.map((property) => property.name);
    assert.ok(customNames.includes("X-MS-CARDPICTURE"));
    assert.ok(customNames.includes("X-MS-OL-DESIGN"));
    assert.ok(customNames.includes("X-MS-OL-DEFAULT-POSTAL-ADDRESS"));
    assert.ok(entry.card.revision);

    const nameProperty = entry.raw.properties.find((property) => property.name === "N");
    const parameterNames = nameProperty?.parameters.map((parameter) => parameter.name);
    assert.deepEqual(parameterNames, ["LANGUAGE", "CHARSET"]);
  });

  it("keeps the whole picture block in X-MS-CARDPICTURE and stops at the next property", async () => {
    const [entry] = await loadFixtureCards("outlook/contacts.vcf");
    assert.ok(entry);
    const picture = entry.card.customProperties.find(
      (property) => property.name === "X-MS-CARDPICTURE",
    );

    assert.ok(picture);
    assert.ok(picture.value.length > 100);
    assert.equal(picture.value.includes("X-MS-OL-DESIGN"), false);
    assert.equal(picture.value.includes("\n"), false);
  });

  it("imports a repaired name and ignores the card picture", async () => {
    const [entry] = await loadFixtureCards("outlook/contacts.vcf");
    assert.ok(entry);
    const draft = vCardToContactDraft(entry.card);
    const familySlot = entry.card.name?.familyNames[0] ?? "";

    assert.notEqual(draft.firstName, "");
    assert.ok(draft.lastName);
    assert.equal(isTitleOnly(draft.firstName), false);
    assert.equal(isTitleOnly(draft.lastName), false);
    assert.equal(`${draft.firstName} ${draft.lastName}`, familySlot);
    assert.equal(draft.firstName.split(WHITESPACE_RE).length, 1);
    assert.match(draft.lastName, NON_ASCII_RE);
    assert.equal(draft.middleName, null);
    assert.equal(draft.avatarUri, null);
    assert.equal(draft.emails.length, 1);
  });
});

describe("seznam fixture", () => {
  it("maps the family-only name, address, phone and email of the first card", async () => {
    const [entry] = await loadFixtureCards("seznam/contacts.vcf");
    assert.ok(entry);
    const draft = vCardToContactDraft(entry.card);
    const [address] = draft.addresses;
    const [phone] = draft.phones;
    const [email] = draft.emails;

    // The N property has only a family slot, so the whole name is the last name.
    assert.equal(entry.card.name?.givenNames.length, 0);
    assert.equal(draft.firstName, "");
    assert.equal(draft.lastName, entry.card.fullName);
    assert.equal(draft.middleName, null);

    assert.equal(draft.addresses.length, 1);
    assert.equal(address?.addressLine1, "18 River Road");
    assert.equal(address?.addressCity, "London");
    assert.equal(address?.addressPostalCode, "N1 2AB");
    assert.equal(address?.addressCountry, "United Kingdom");
    assert.equal(address?.addressState, null);
    assert.equal(address?.type, "other");

    assert.equal(draft.phones.length, 1);
    assert.equal(`${phone?.prefix}${phone?.value}`, "+447700900101");
    assert.equal(phone?.type, "home");

    assert.equal(draft.emails.length, 1);
    assert.equal(email?.value, "maya.chen@example.test");
    assert.equal(email?.type, "home");

    assert.equal(draft.website, "https://example.com/ada.lovelace");
    assert.equal(draft.headline, "Operations Lead @Cedar and Coast");
    assert.equal(draft.notes, "Synthetic contact note 1");
  });

  it("maps the second card with three phones, two emails and no address", async () => {
    const entries = await loadFixtureCards("seznam/contacts.vcf");
    const [, entry] = entries;
    assert.equal(entries.length, 2);
    assert.ok(entry);
    const draft = vCardToContactDraft(entry.card);

    assert.equal(draft.firstName, "Taylor");
    assert.equal(draft.lastName, "Brooks");
    assert.equal(draft.addresses.length, 0);
    assert.equal(draft.phones.length, 3);
    // The three numbers and the two addresses differ, so none is dropped as a duplicate.
    assert.equal(new Set(draft.phones.map((phone) => `${phone.prefix}${phone.value}`)).size, 3);
    assert.equal(draft.emails.length, 2);
    assert.equal(new Set(draft.emails.map((email) => email.value)).size, 2);
    assert.equal(draft.website, "https://example.com/taylor.brooks");
    assert.equal(draft.headline, "Customer success @Northwind Labs");
  });

  it("reads the name from the display name when the file has one name field", async () => {
    const [entry] = await loadFixtureCards("seznam/contacts.vcf");
    assert.ok(entry);
    const draft = vCardToContactDraft(entry.card, { nameFromFormattedName: true });

    assert.equal(draft.firstName, "Maya");
    assert.equal(draft.lastName, "Chen");
    assert.equal(draft.middleName, null);
  });
});

/** The shapes Seznam writes. It validates nothing a user types, so the file holds junk. */
function seznamCard(...lines: string[]): string {
  return `${["BEGIN:VCARD", "VERSION:4.0", ...lines, "END:VCARD"].join("\r\n")}\r\n`;
}

describe("vCardToContactDraft import validation: duplicates", () => {
  const draftOf = (...lines: string[]) =>
    vCardToContactDraft(parseVCard(seznamCard("FN:Jan Novak", ...lines)).card, {
      defaultCountry: "CZ",
    });

  it("keeps one copy of a phone listed twice, whatever its formatting", () => {
    const draft = draftOf(
      "TEL:+420777888999",
      "TEL:+420 777 888 999",
      "TEL:00420777888999",
      "TEL:777888999",
      "TEL:+420777111222",
    );

    assert.deepEqual(
      draft.phones.map((phone) => `${phone.prefix}${phone.value}`),
      ["+420777888999", "+420777111222"],
    );
  });

  it("keeps one copy of an email listed twice, ignoring case", () => {
    const draft = draftOf(
      "EMAIL:jan@example.com",
      "EMAIL:JAN@Example.com",
      "EMAIL:other@example.com",
    );

    assert.deepEqual(
      draft.emails.map((email) => email.value),
      ["jan@example.com", "other@example.com"],
    );
  });

  it("lets a preferred duplicate make the kept entry preferred", () => {
    const draft = draftOf("EMAIL:jan@example.com", "EMAIL;PREF=1:jan@example.com");

    assert.equal(draft.emails.length, 1);
    assert.equal(draft.emails[0]?.preferred, true);
  });

  it("keeps every entry that differs", () => {
    const draft = draftOf("TEL:+420777888999", "TEL:+420777888998", "EMAIL:a@example.com");

    assert.equal(draft.phones.length, 2);
    assert.equal(draft.emails.length, 1);
  });
});

describe("vCardToContactDraft import validation: phones", () => {
  const phonesOf = (draft: ReturnType<typeof vCardToContactDraft>) =>
    draft.phones.map((phone) => `${phone.prefix}${phone.value}`);

  it("drops phones that fail the check of a hand-typed number", () => {
    const parsed = parseVCard(
      seznamCard("FN:Jan Novak", "TEL:22", "TEL:777777", "TEL:777777777777777"),
    );
    const draft = vCardToContactDraft(parsed.card, { defaultCountry: "CZ" });

    assert.deepEqual(draft.phones, []);
  });

  it("keeps and normalizes the phones that pass", () => {
    const parsed = parseVCard(
      seznamCard(
        "FN:Jan Novak",
        "TEL:777777",
        "TEL:777777777",
        "TEL:+420 777 888 999",
        "TEL:00420777111222",
        "TEL:420777333444",
      ),
    );
    const draft = vCardToContactDraft(parsed.card, { defaultCountry: "CZ" });

    assert.deepEqual(phonesOf(draft), [
      "+420777777777",
      "+420777888999",
      "+420777111222",
      "+420777333444",
    ]);
  });

  it("reads a tel: URI the same way", () => {
    const parsed = parseVCard(seznamCard("FN:Jan Novak", "TEL;VALUE=uri:tel:+420777777777"));
    const draft = vCardToContactDraft(parsed.card, { defaultCountry: null });

    assert.deepEqual(phonesOf(draft), ["+420777777777"]);
  });

  it("drops a bare number when the user has no default country", () => {
    const parsed = parseVCard(seznamCard("FN:Jan Novak", "TEL:777777777", "TEL:+420777777777"));
    const draft = vCardToContactDraft(parsed.card, { defaultCountry: null });

    assert.deepEqual(phonesOf(draft), ["+420777777777"]);
  });
});

describe("vCardToContactDraft import validation: websites", () => {
  const websiteOf = (...lines: string[]) =>
    vCardToContactDraft(parseVCard(seznamCard("FN:Jan Novak", ...lines)).card).website;

  it("drops a website that fails the check of a hand-typed one", () => {
    assert.equal(websiteOf("URL:web"), null);
    assert.equal(websiteOf("URL:web."), null);
  });

  it("keeps a normal website, normalized", () => {
    assert.equal(websiteOf("URL:example.com"), "https://example.com/");
    assert.equal(websiteOf("URL:https://example.com/jan"), "https://example.com/jan");
  });

  it("uses a later valid URL when the best one is junk", () => {
    assert.equal(
      websiteOf("URL;PREF=1:web.", "URL:https://example.com/jan"),
      "https://example.com/jan",
    );
  });

  it("reads LinkedIn from an instant messaging address only when the host is LinkedIn", () => {
    const linkedinOf = (impp: string) =>
      vCardToContactDraft(parseVCard(seznamCard("FN:Jan Novak", `IMPP:${impp}`)).card).linkedin;

    assert.equal(linkedinOf("https://linkedin.com/in/jan"), "https://linkedin.com/in/jan");
    assert.equal(linkedinOf("https://cz.linkedin.com/in/jan"), "https://cz.linkedin.com/in/jan");
    assert.equal(linkedinOf("https://notlinkedin.com/in/jan"), null);
    assert.equal(linkedinOf("https://example.net/linkedin.com/in/jan"), null);
  });

  it("files a LinkedIn, Instagram or Facebook URL as that social handle, not as the website", () => {
    const draft = vCardToContactDraft(
      parseVCard(
        seznamCard(
          "FN:Jan Novak",
          "URL:https://www.linkedin.com/in/jan-novak/",
          "URL:https://instagram.com/jan.novak",
          "URL:https://www.facebook.com/jan.novak",
        ),
      ).card,
    );

    assert.equal(draft.linkedin, "jan-novak");
    assert.equal(draft.instagram, "jan.novak");
    assert.equal(draft.facebook, "jan.novak");
    assert.equal(draft.website, null);
  });

  it("lets an instant-messaging social value win over a URL", () => {
    const draft = vCardToContactDraft(
      parseVCard(
        seznamCard(
          "FN:Jan Novak",
          "URL:https://instagram.com/from.url",
          "IMPP:instagram:from.impp",
        ),
      ).card,
    );

    assert.equal(draft.instagram, "from.impp");
  });
});

describe("vCardToContactDraft import validation: emails", () => {
  const emailsOf = (...lines: string[]) =>
    vCardToContactDraft(parseVCard(seznamCard("FN:Jan Novak", ...lines)).card).emails.map(
      (email) => email.value,
    );

  it("drops a value that does not have the shape of an address", () => {
    assert.deepEqual(emailsOf("EMAIL:", "EMAIL:jan", "EMAIL:jan@", "EMAIL:jan@example"), []);
  });

  it("keeps an address and trims it", () => {
    assert.deepEqual(emailsOf("EMAIL:jan@example.com", "EMAIL:", "EMAIL:masil@senz.cz"), [
      "jan@example.com",
      "masil@senz.cz",
    ]);
  });
});

describe("vCardToContactDraft: one name field (Seznam)", () => {
  const seznamName = (fn: string, n: string, nameFromFormattedName: boolean) => {
    const draft = vCardToContactDraft(parseVCard(seznamCard(`FN:${fn}`, `N:${n}`)).card, {
      nameFromFormattedName,
    });
    return { first: draft.firstName, last: draft.lastName, middle: draft.middleName };
  };

  it("splits a multi-word name into first, middle and last name with parseFullName", () => {
    assert.deepEqual(
      seznamName("jmeno prijmeni someone anonym", "anonym;jmeno prijmeni someone;;", true),
      { first: "jmeno", last: "anonym", middle: "prijmeni someone" },
    );
  });

  it("splits a two-word name into first and last name", () => {
    assert.deepEqual(seznamName("Jan Novak", "Novak;Jan;;", true), {
      first: "Jan",
      last: "Novak",
      middle: null,
    });
  });

  it("makes a one-word name the first name and leaves the last name empty", () => {
    assert.deepEqual(seznamName("nekdo", "nekdo;;;", true), {
      first: "nekdo",
      last: null,
      middle: null,
    });
  });

  it("keeps the N-based result when the switch is off", () => {
    assert.deepEqual(
      seznamName("jmeno prijmeni someone anonym", "anonym;jmeno prijmeni someone;;", false),
      { first: "jmeno prijmeni someone", last: "anonym", middle: null },
    );
    assert.deepEqual(seznamName("nekdo", "nekdo;;;", false), {
      first: "",
      last: "nekdo",
      middle: null,
    });
  });

  it("falls back to N when the display name is empty", () => {
    assert.deepEqual(seznamName("", "Novak;Jan;;", true), {
      first: "Jan",
      last: "Novak",
      middle: null,
    });
  });
});

describe("the CardDAV parser keeps its lenient phone reading", () => {
  it("still places bare digits as an international number, because the import options do not apply", () => {
    const source = card(`UID:${UID}`, "N:Novak;Jan;;;", "FN:Jan Novak", "TEL:777777");
    const parsed = parseDeviceCard(source, { defaultCountry: "CZ" });

    if (parsed.kind !== "person") {
      throw new Error(`Expected a person card, got ${parsed.kind}`);
    }
    assert.deepEqual(
      parsed.projection.phones.map((phone) => phone.value),
      ["+777777"],
    );
  });
});
