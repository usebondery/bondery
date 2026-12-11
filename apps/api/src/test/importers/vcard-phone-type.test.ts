/**
 * Layer 2: a Bondery phone type survives the vCard round trip.
 *
 * "mobile" is vCard `TYPE=cell`, the label Apple, Google, and Samsung write for a mobile number.
 * Home and work keep their own names, and a number with no usable type falls back to home.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Contact } from "@bondery/schemas";
import { EXAMPLE_CONTACT } from "@bondery/schemas/openapi/fixtures";
import { contactToVCard, parseVCard, serializeVCard, vCardToContactDraft } from "@bondery/vcard";

function vcardWithTelType(types: string): string {
  return [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "FN:Ada Lovelace",
    "N:Lovelace;Ada;;;",
    `TEL;TYPE=${types}:+420123456789`,
    "END:VCARD",
  ].join("\r\n");
}

function importedPhoneType(types: string) {
  const draft = vCardToContactDraft(parseVCard(vcardWithTelType(types)).card);
  return draft.phones[0]?.type;
}

const CELL_TEL = /TEL;[^\r\n]*TYPE=cell[^\r\n]*:[^\r\n]*420123456789/u;
const HOME_TEL = /TEL;[^\r\n]*TYPE=home[^\r\n]*:[^\r\n]*420223456789/u;
const WORK_TEL = /TEL;[^\r\n]*TYPE=work[^\r\n]*:[^\r\n]*420323456789/u;
const MOBILE_TYPE = /TYPE=mobile/u;

describe("vCard phone type: import", () => {
  it("maps CELL to mobile", () => {
    assert.equal(importedPhoneType("CELL,VOICE"), "mobile");
  });

  it("maps WORK to work and HOME to home", () => {
    assert.equal(importedPhoneType("WORK,VOICE"), "work");
    assert.equal(importedPhoneType("HOME,VOICE"), "home");
  });

  it("falls back to home when the TEL has no known type", () => {
    assert.equal(importedPhoneType("VOICE"), "home");
  });
});

describe("vCard phone type: export", () => {
  const contact: Contact = {
    ...EXAMPLE_CONTACT,
    phones: [
      { preferred: true, prefix: "+420", type: "mobile", value: "123456789" },
      { preferred: false, prefix: "+420", type: "home", value: "223456789" },
      { preferred: false, prefix: "+420", type: "work", value: "323456789" },
    ],
  };

  it("writes mobile as TYPE=cell and keeps home and work", () => {
    const text = serializeVCard(contactToVCard(contact));

    assert.match(text, CELL_TEL);
    assert.match(text, HOME_TEL);
    assert.match(text, WORK_TEL);
    assert.doesNotMatch(text, MOBILE_TYPE);
  });

  it("round-trips the three types", () => {
    const text = serializeVCard(contactToVCard(contact));
    const draft = vCardToContactDraft(parseVCard(text).card);

    assert.deepEqual(
      draft.phones.map((phone) => phone.type),
      ["mobile", "home", "work"],
    );
  });
});
