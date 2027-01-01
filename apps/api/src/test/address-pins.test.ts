/**
 * Map pins of imported addresses: the lookup is queued with the address, and a worker adds the pin
 * later (docs/adr/0050). Needs a migrated Postgres.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import type { ContactAddressEntry, VCardPreparedContact } from "@bondery/schemas";
import type { DomainContext } from "../domains/_shared/context.js";
import { lookUpAddressPins } from "../domains/contacts/address-pins/look-up.js";
import {
  listAddressesWithoutPin,
  setAddressKept,
  setAddressPin,
} from "../domains/contacts/address-pins/missing-pins.js";
import { getAddressPinProgress } from "../domains/contacts/address-pins/progress.js";
import { updateContact } from "../domains/contacts/update-contact.js";
import { commitVCardImport } from "../domains/import/vcard.js";
import { attachContactAddresses } from "../lib/contacts/addresses.js";
import { type GeocodeResult, setGeocoderForTests } from "../lib/integrations/mapy.js";
import { configureMapsClient } from "../lib/integrations/mapy-client.js";
import logger from "../lib/platform/logger.js";
import { parseVCardUpload } from "../routes/import/vcard/parser.js";
import { assertSyncLogMatchesBootstrap } from "./assert-sync-log-matches-bootstrap.js";
import { failingDb } from "./failing-db.js";
import { createSilentGeocoder } from "./importers/geocoder.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const KNOWN_STREET = "Veveri 1";
const UNKNOWN_STREET = "Nowhere 9";
const PAGE = { kept: false, limit: 50, offset: 0 };
const userIds: string[] = [];

function placeAt(lat: number, lon: number): GeocodeResult {
  return {
    city: "Brno",
    country: "Czechia",
    countryCode: "CZ",
    formattedLabel: "Brno, CZ",
    lat,
    locationEwkt: `SRID=4326;POINT(${lon} ${lat})`,
    lon,
    name: "Brno",
    postalCode: null,
    state: "South Moravian Region",
    stateCode: null,
  };
}

/** Knows one street in Brno, and Brno itself. `onLookUp` runs while the worker waits. */
function useBrnoGeocoder(onLookUp: () => Promise<void> = () => Promise.resolve()) {
  const isBrno = (text: string) => text.startsWith("Brno");
  setGeocoderForTests({
    cachedGeocodeLocation: () => Promise.resolve(null),
    lookUpPlace: (location) =>
      Promise.resolve(
        isBrno(location) ? { geo: placeAt(49.19, 16.6), timezone: "Europe/Prague" } : null,
      ),
    lookUpStreet: async (query) => {
      await onLookUp();
      return query.startsWith(KNOWN_STREET) ? placeAt(49.2, 16.59) : null;
    },
    timezoneForCoordinates: () => Promise.resolve("Europe/Prague"),
  });
}

async function newUser(): Promise<DomainContext> {
  const id = randomUUID();
  const email = `address-pins-${id}@example.test`;
  await prisma.user.create({ data: { email, id, name: "Address Pins" } });
  userIds.push(id);
  return { user: { email, id } };
}

/** One card per address. An address is `street;city;region;postal code;country`. */
function cards(...addresses: string[]): VCardPreparedContact[] {
  const text = addresses
    .map(
      (address, index) =>
        `BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Ada ${index}\r\nN:${index};Ada;;;\r\nADR;TYPE=home:;;${address}\r\nEND:VCARD\r\n`,
    )
    .join("");
  return parseVCardUpload([{ content: Buffer.from(text), fileName: "a.vcf" }]);
}

async function addressesOf(ctx: DomainContext) {
  return prisma.peopleAddress.findMany({
    include: { geocodeLookup: true, person: true },
    orderBy: { value: "asc" },
    where: { userId: ctx.user.id },
  });
}

async function onlyAddressOf(ctx: DomainContext) {
  const [address] = await addressesOf(ctx);
  assert.ok(address);
  return address;
}

/** The entry as a client reads it, and sends it back in a save. */
async function entriesOf(ctx: DomainContext, personId: string): Promise<ContactAddressEntry[]> {
  const [contact] = await attachContactAddresses(prisma, ctx.user.id, [{ id: personId }]);
  assert.ok(contact);
  return contact.addresses;
}

beforeEach(() => {
  configureMapsClient({ apiKey: "test-key" });
  useBrnoGeocoder();
});

afterEach(() => {
  setGeocoderForTests(null);
  configureMapsClient(null);
});

after(async () => {
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.$disconnect();
});

describe("import", () => {
  it("saves every address as the file holds it, while the map service gives no answer", async () => {
    setGeocoderForTests(createSilentGeocoder());
    const ctx = await newUser();

    await commitVCardImport(ctx, cards(`${UNKNOWN_STREET};Brno;;602 00;Czechia`));

    const address = await onlyAddressOf(ctx);
    assert.equal(address.value, "Nowhere 9, Brno, 602 00, Czechia");
    assert.equal(address.addressPostalCode, "602 00");
    assert.equal(address.geocodeLookup?.status, "pending");
    await assertSyncLogMatchesBootstrap(ctx.user.id);
  });

  it("saves no contact when the lookups cannot be queued", async () => {
    const ctx = await newUser();
    await assert.rejects(
      commitVCardImport(
        { ...ctx, db: failingDb("addressGeocodeQueue", "createMany") },
        cards(`${KNOWN_STREET};Brno;;;Czechia`),
      ),
    );
    assert.equal(await prisma.people.count({ where: { userId: ctx.user.id } }), 0);
  });

  it("queues no lookup for an address that has a point in the file", async () => {
    const ctx = await newUser();
    const [contact] = cards(`${KNOWN_STREET};Brno;;;Czechia`);
    assert.ok(contact);
    const addresses = contact.addresses.map((item) => ({ ...item, latitude: 1, longitude: 2 }));

    await commitVCardImport(ctx, [{ ...contact, addresses }]);

    const address = await onlyAddressOf(ctx);
    assert.equal(address.latitude, 1);
    assert.equal(address.geocodeLookup, null);
  });

  it("counts two requests of one import as one run", async () => {
    const ctx = await newUser();
    await commitVCardImport(ctx, cards(`${KNOWN_STREET};Brno;;;Czechia`));
    await lookUpAddressPins(ctx.user.id, logger);
    await commitVCardImport(ctx, cards(`${UNKNOWN_STREET};Praha;;;Czechia`));

    assert.deepEqual(await getAddressPinProgress(ctx), {
      completedCount: 1,
      foundCount: 1,
      notFoundCount: 0,
      state: "running",
      totalCount: 2,
    });
  });
});

describe("worker", () => {
  it("adds the pin of the street, and the place of the contact", async () => {
    const ctx = await newUser();
    await commitVCardImport(ctx, cards(`${KNOWN_STREET};Brno;;602 00;`));

    await lookUpAddressPins(ctx.user.id, logger);

    const address = await onlyAddressOf(ctx);
    assert.equal(address.latitude, 49.2);
    assert.equal(address.geocodeConfidence, "verified");
    assert.equal(address.addressCountryCode, "CZ", "an empty part is filled");
    assert.equal(address.value, "Veveri 1, Brno, 602 00", "the text stays");
    assert.equal(address.geocodeLookup?.status, "found");
    assert.equal(address.person.latitude, 49.2);
    assert.equal(address.person.location, "Brno, CZ");
    assert.equal(address.person.timezone, "Europe/Prague");
    await assertSyncLogMatchesBootstrap(ctx.user.id);
  });

  it("uses the city when the street is unknown", async () => {
    const ctx = await newUser();
    await commitVCardImport(ctx, cards(`${UNKNOWN_STREET};Brno;;;`));

    await lookUpAddressPins(ctx.user.id, logger);

    const address = await onlyAddressOf(ctx);
    assert.equal(address.latitude, 49.19);
    assert.equal(address.addressGranularity, "city");
    assert.equal(address.geocodeConfidence, "unverifiable");
  });

  it("keeps the place that a contact already has", async () => {
    const ctx = await newUser();
    await commitVCardImport(ctx, cards(`${KNOWN_STREET};Brno;;;`));
    await prisma.people.updateMany({
      data: { location: "Lisbon" },
      where: { userId: ctx.user.id },
    });

    await lookUpAddressPins(ctx.user.id, logger);

    const { latitude, person } = await onlyAddressOf(ctx);
    assert.equal(latitude, 49.2);
    assert.equal(person.location, "Lisbon");
    assert.equal(person.latitude, null);
  });

  it("works through more addresses than one batch", async () => {
    const ctx = await newUser();
    await commitVCardImport(
      ctx,
      cards(...Array.from({ length: 23 }, () => `${KNOWN_STREET};Brno;;;`)),
    );
    await Promise.all([
      lookUpAddressPins(ctx.user.id, logger),
      lookUpAddressPins(ctx.user.id, logger),
    ]);

    const addresses = await addressesOf(ctx);
    assert.equal(addresses.filter((row) => row.latitude === 49.2).length, 23);
    assert.ok(
      addresses.every((row) => row.geocodeLookup?.attempts === 1),
      "two workers never take the same address",
    );
  });

  it("waits and reports a delay when the map service gives no answer", async () => {
    setGeocoderForTests(createSilentGeocoder());
    const ctx = await newUser();
    await commitVCardImport(ctx, cards(`${KNOWN_STREET};Brno;;;`));

    await lookUpAddressPins(ctx.user.id, logger);

    const { geocodeLookup, latitude } = await onlyAddressOf(ctx);
    assert.equal(latitude, null);
    assert.equal(geocodeLookup?.status, "pending");
    assert.ok(geocodeLookup.nextAttemptAt > new Date());
    assert.equal((await getAddressPinProgress(ctx)).state, "delayed");

    // The service is back, and the wait is over.
    useBrnoGeocoder();
    await prisma.addressGeocodeQueue.updateMany({
      data: { nextAttemptAt: new Date(0) },
      where: { userId: ctx.user.id },
    });
    await lookUpAddressPins(ctx.user.id, logger);
    assert.equal((await onlyAddressOf(ctx)).latitude, 49.2);
  });

  it("drops an answer for a text that changed during the lookup", async () => {
    const ctx = await newUser();
    await commitVCardImport(ctx, cards(`${KNOWN_STREET};Brno;;;`));
    let isFirst = true;
    useBrnoGeocoder(async () => {
      if (isFirst) {
        isFirst = false;
        await prisma.peopleAddress.updateMany({
          data: { addressCity: "Praha", addressLine1: UNKNOWN_STREET },
          where: { userId: ctx.user.id },
        });
      }
    });

    await lookUpAddressPins(ctx.user.id, logger);

    const address = await onlyAddressOf(ctx);
    assert.equal(address.latitude, null, "the pin of the old street is not saved");
    assert.equal(address.geocodeLookup?.status, "not_found", "the new text got its own lookup");
  });

  it("writes no answer of a batch when one of them fails", async () => {
    const ctx = await newUser();
    await commitVCardImport(ctx, cards(`${KNOWN_STREET};Brno;;;`, "Broken 2;Brno;;;"));
    setGeocoderForTests({
      cachedGeocodeLocation: () => Promise.resolve(null),
      lookUpPlace: () => Promise.resolve(null),
      // Postgres takes no zero byte in a text.
      lookUpStreet: (query) =>
        Promise.resolve({
          ...placeAt(49.2, 16.59),
          state: query.startsWith("Broken") ? "\u0000" : null,
        }),
      timezoneForCoordinates: () => Promise.resolve(null),
    });

    await assert.rejects(lookUpAddressPins(ctx.user.id, logger));

    for (const address of await addressesOf(ctx)) {
      assert.equal(address.latitude, null);
      assert.equal(address.geocodeLookup?.status, "pending");
      assert.equal(address.person.location, null);
    }
  });
});

describe("addresses without a pin", () => {
  async function withMissingPin() {
    const ctx = await newUser();
    await commitVCardImport(ctx, cards(`${UNKNOWN_STREET};Atlantis;;;`));
    await lookUpAddressPins(ctx.user.id, logger);
    return { address: await onlyAddressOf(ctx), ctx };
  }

  it("lists them, and moves a kept one to the other list and back", async () => {
    const { address, ctx } = await withMissingPin();

    const { addresses, pagination } = await listAddressesWithoutPin(ctx, PAGE);
    assert.equal(pagination.totalCount, 1);
    assert.equal(addresses[0]?.value, "Nowhere 9, Atlantis");
    assert.equal(addresses[0]?.contact.id, address.personId);

    await setAddressKept(ctx, address.id, true);
    assert.equal((await listAddressesWithoutPin(ctx, PAGE)).addresses.length, 0);
    assert.equal((await listAddressesWithoutPin(ctx, { ...PAGE, kept: true })).addresses.length, 1);

    await setAddressKept(ctx, address.id, false);
    assert.equal((await listAddressesWithoutPin(ctx, PAGE)).addresses.length, 1);
  });

  it("puts an address at the chosen place and keeps its text", async () => {
    const { address, ctx } = await withMissingPin();

    await setAddressPin(ctx, address.id, {
      addressCity: "Brno",
      addressCountry: "Czechia",
      addressCountryCode: "CZ",
      addressGranularity: "city",
      addressState: null,
      latitude: 49.19,
      longitude: 16.6,
      timezone: null,
    });

    const saved = await onlyAddressOf(ctx);
    assert.equal(saved.latitude, 49.19);
    assert.equal(saved.value, "Nowhere 9, Atlantis");
    assert.equal(saved.person.latitude, 49.19);
    assert.equal((await listAddressesWithoutPin(ctx, PAGE)).addresses.length, 0);
    await assertSyncLogMatchesBootstrap(ctx.user.id);
  });

  it("saves no pin when the lookup row cannot be updated", async () => {
    const { address, ctx } = await withMissingPin();
    await assert.rejects(
      setAddressPin({ ...ctx, db: failingDb("addressGeocodeQueue", "updateMany") }, address.id, {
        addressCity: null,
        addressCountry: null,
        addressCountryCode: null,
        addressGranularity: "address",
        addressState: null,
        latitude: 1,
        longitude: 1,
        timezone: null,
      }),
    );
    assert.equal((await onlyAddressOf(ctx)).latitude, null);
  });

  it("answers not found for an address of another account", async () => {
    const { address } = await withMissingPin();
    const stranger = await newUser();
    await assert.rejects(setAddressKept(stranger, address.id, true), { code: "not_found" });
  });

  it("forgets the lookup when the person writes another address", async () => {
    const { address, ctx } = await withMissingPin();
    const [entry] = await entriesOf(ctx, address.personId);
    assert.ok(entry);

    await updateContact(ctx, {
      patch: { addresses: [{ ...entry, label: "Old flat" }] },
      personId: address.personId,
    });
    assert.equal((await listAddressesWithoutPin(ctx, PAGE)).addresses.length, 1, "same place");

    await updateContact(ctx, {
      patch: { addresses: [{ ...entry, value: "Elsewhere" }] },
      personId: address.personId,
    });
    assert.equal((await listAddressesWithoutPin(ctx, PAGE)).addresses.length, 0);
    assert.equal((await onlyAddressOf(ctx)).id, address.id, "the address keeps its id");
  });
});
