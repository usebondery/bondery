import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONTACT_FIELD_MAX_LENGTHS, type ContactAddressEntry } from "@bondery/schemas";
import { type CardDavPersonInput, projectCard } from "@bondery/vcard";
import { buildDevicePatch, DeviceCardValueError } from "./device-patch.js";
import type { MergedFieldGroup } from "./merge.js";

const NO_EXISTING = { addresses: [], dates: [], emails: [], phones: [] };

function deviceCard(overrides: Partial<CardDavPersonInput> = {}) {
  return projectCard({
    addresses: [],
    emails: [],
    firstName: "Ada",
    headline: null,
    id: "device",
    importantDates: [],
    language: null,
    lastName: null,
    middleName: null,
    phones: [],
    photoVersion: null,
    socials: [],
    tags: [],
    timezone: null,
    ...overrides,
  });
}

function patchFor(groups: MergedFieldGroup[], overrides: Partial<CardDavPersonInput> = {}) {
  return buildDevicePatch({
    defaultCountry: "CZ",
    existing: NO_EXISTING,
    groups: new Set(groups),
    projection: deviceCard(overrides),
  });
}

const storedAddress: ContactAddressEntry = {
  addressCity: "Brno",
  addressCountry: "Czechia",
  addressCountryCode: "CZ",
  addressFormatted: "Hlavni 5, Brno",
  addressGeocodeSource: "mapy.com",
  addressGranularity: "address",
  addressLine1: "Hlavni 5",
  addressLine2: null,
  addressPostalCode: "60200",
  addressState: null,
  addressStateCode: null,
  geocodeConfidence: "verified",
  id: "01970a4e-6d2b-7c31-9f4a-2b8c5d7e9f10",
  label: null,
  latitude: 49.19,
  longitude: 16.6,
  timezone: "Europe/Prague",
  type: "home",
  value: "Hlavni 5, Brno 60200, Czechia",
};

describe("buildDevicePatch", () => {
  it("writes only the groups it is given", () => {
    const { patch } = patchFor(["headline"], { firstName: "Changed", headline: "CTO @ Acme" });
    assert.deepEqual(patch, { headline: "CTO @Acme" });
  });

  it("cuts a long name and headline to the limit", () => {
    const long = "a".repeat(CONTACT_FIELD_MAX_LENGTHS.headline + 1);
    const { patch } = patchFor(["name", "headline"], { firstName: long, headline: long });
    assert.equal(patch.firstName?.length, CONTACT_FIELD_MAX_LENGTHS.firstName);
    assert.equal(patch.headline?.length, CONTACT_FIELD_MAX_LENGTHS.headline);
  });

  it("splits a phone number into prefix and national number", () => {
    const { patch } = patchFor(["phones"], {
      phones: [{ preferred: true, prefix: "", sortOrder: 0, type: "work", value: "+420777123456" }],
    });
    assert.ok(patch.phones?.[0]?.id, "a new number gets an id");
    assert.deepEqual(patch.phones, [
      { id: patch.phones[0].id, preferred: true, prefix: "+420", type: "work", value: "777123456" },
    ]);
  });

  it("keeps the ids of a phone and an email that the device sends again", () => {
    const phone = { id: "phone-1", prefix: "+420", value: "777123456" };
    const email = { id: "email-1", value: "Ada@example.com" };
    const { patch } = buildDevicePatch({
      defaultCountry: "CZ",
      existing: {
        ...NO_EXISTING,
        emails: [{ ...email, preferred: false, type: "home" }],
        phones: [{ ...phone, preferred: false, type: "home" }],
      },
      groups: new Set<MergedFieldGroup>(["emails", "phones"]),
      projection: deviceCard({
        emails: [{ preferred: true, sortOrder: 0, type: "work", value: "ada@example.com" }],
        phones: [
          { preferred: true, prefix: "", sortOrder: 0, type: "mobile", value: "+420777123456" },
        ],
      }),
    });
    assert.deepEqual(patch.phones, [{ ...phone, preferred: true, type: "mobile" }]);
    assert.deepEqual(patch.emails, [
      { id: "email-1", preferred: true, type: "work", value: "ada@example.com" },
    ]);
  });

  it("keeps the phone type, including mobile", () => {
    const { patch } = patchFor(["phones"], {
      phones: [
        { preferred: true, prefix: "", sortOrder: 0, type: "mobile", value: "+420601234567" },
        { preferred: false, prefix: "", sortOrder: 1, type: "home", value: "+420222123456" },
      ],
    });
    assert.deepEqual(
      patch.phones?.map((phone) => phone.type),
      ["mobile", "home"],
    );
  });

  it("throws for a phone number it cannot read", () => {
    assert.throws(
      () =>
        patchFor(["phones"], {
          phones: [{ preferred: false, prefix: "", sortOrder: 0, type: "home", value: "12" }],
        }),
      DeviceCardValueError,
    );
  });

  it("falls back to the first email when the card has no name", () => {
    const { patch } = patchFor(["name"], {
      emails: [{ preferred: false, sortOrder: 0, type: "home", value: "anon@example.com" }],
      firstName: "",
    });
    assert.equal(patch.firstName, "anon@example.com");
  });

  it("keeps the coordinates of a stored address that the device sends again", () => {
    const { patch } = buildDevicePatch({
      defaultCountry: "CZ",
      existing: { ...NO_EXISTING, addresses: [storedAddress] },
      groups: new Set<MergedFieldGroup>(["addresses"]),
      projection: deviceCard({
        addresses: [
          {
            city: "Brno",
            country: "Czechia",
            label: null,
            line1: "Hlavni 5",
            line2: null,
            postalCode: "60200",
            state: null,
            type: "work",
          },
          {
            city: "Praha",
            country: null,
            label: null,
            line1: null,
            line2: null,
            postalCode: null,
            state: null,
            type: "home",
          },
        ],
      }),
    });
    const [kept, added] = patch.addresses ?? [];
    assert.equal(kept?.id, storedAddress.id);
    assert.ok(added?.id && added.id !== storedAddress.id);
    assert.equal(kept?.latitude, 49.19);
    assert.equal(kept?.type, "work", "the device owns the type");
    assert.equal(added?.latitude, null);
    assert.equal(added?.addressCity, "Praha");
  });

  it("keeps the reminder setting of a stored date that the device sends again", () => {
    const { dates } = buildDevicePatch({
      defaultCountry: "CZ",
      existing: {
        ...NO_EXISTING,
        dates: [
          { date: "1990-04-02", id: "date-1", note: null, notifyDaysBefore: 3, type: "birthday" },
        ],
      },
      groups: new Set<MergedFieldGroup>(["dates"]),
      projection: deviceCard({
        importantDates: [{ date: "1990-04-02", note: null, type: "birthday" }],
      }),
    });
    assert.deepEqual(dates, [
      { date: "1990-04-02", id: "date-1", note: null, notifyDaysBefore: 3, type: "birthday" },
    ]);
  });

  it("stores a date with an unknown year under the sentinel year", () => {
    const { dates } = patchFor(["dates"], {
      importantDates: [{ date: "1604-04-02", note: null, type: "birthday" }],
    });
    assert.equal(dates?.[0]?.date, "1604-04-02");
  });

  it("maps timezone and language groups onto the contact patch", () => {
    const { patch } = patchFor(["timezone", "language"], {
      language: "cs",
      timezone: "Europe/Prague",
    });
    assert.equal(patch.timezone, "Europe/Prague");
    assert.equal(patch.language, "cs");
  });

  it("clears timezone and language when the projection carries null", () => {
    const { patch } = patchFor(["timezone", "language"]);
    assert.equal(patch.timezone, null);
    assert.equal(patch.language, null);
  });

  it("does not write categories onto the contact patch", () => {
    const { patch, dates } = patchFor(["categories"], {
      tags: [{ label: "VIP" }, { label: "Client" }],
    });
    assert.deepEqual(patch, {});
    assert.equal(dates, undefined);
  });
});
