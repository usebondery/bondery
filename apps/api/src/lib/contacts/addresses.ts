import type { PrismaClient } from "@bondery/db";
import type { ContactAddressEntry, ContactAddressType } from "@bondery/schemas";
import type { ContactWithId } from "../data/select-fragments.js";
import type { SyncedWrite } from "../sync/synced-write.js";
import { parseEntryId } from "./channels.js";
import { type ContactListStore, saveContactList } from "./save-contact-list.js";

const MAX_ADDRESS_ENTRIES = 5;
const CZECHIA_MIN_LATITUDE = 48.4;
const CZECHIA_MAX_LATITUDE = 51.2;
const CZECHIA_MIN_LONGITUDE = 12;
const CZECHIA_MAX_LONGITUDE = 19;

/** The stored fields of an address entry. */
const ADDRESS_SELECT = {
  addressCity: true,
  addressCountry: true,
  addressCountryCode: true,
  addressFormatted: true,
  addressGeocodeSource: true,
  addressGranularity: true,
  addressLine1: true,
  addressLine2: true,
  addressPostalCode: true,
  addressState: true,
  addressStateCode: true,
  geocodeConfidence: true,
  id: true,
  label: true,
  latitude: true,
  longitude: true,
  timezone: true,
  type: true,
  value: true,
} as const;

type ContactWithAddresses = {
  addresses: ContactAddressEntry[];
};

function normalizeAddressType(value: unknown): ContactAddressType {
  if (value === "work") {
    return "work";
  }
  if (value === "other") {
    return "other";
  }
  return "home";
}

function normalizeAddressGranularity(value: unknown): "address" | "city" | "state" | "country" {
  if (value === "city") {
    return "city";
  }
  if (value === "state") {
    return "state";
  }
  if (value === "country") {
    return "country";
  }
  return "address";
}

function normalizeGeocodeConfidence(value: unknown): ContactAddressEntry["geocodeConfidence"] {
  return value === "verified" || value === "unverifiable" ? value : null;
}

function parseCoordinateValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return null;
    }

    const normalized = trimmed.replace(",", ".");
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function isValidCoordinatePair(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function isWithinCzechiaBounds(latitude: number, longitude: number): boolean {
  return (
    latitude >= CZECHIA_MIN_LATITUDE &&
    latitude <= CZECHIA_MAX_LATITUDE &&
    longitude >= CZECHIA_MIN_LONGITUDE &&
    longitude <= CZECHIA_MAX_LONGITUDE
  );
}

function normalizeCoordinatePair(
  latitude: number | null,
  longitude: number | null,
  countryCode?: string | null,
): { latitude: number | null; longitude: number | null } {
  if (latitude === null || longitude === null) {
    return { latitude: null, longitude: null };
  }

  const directValid = isValidCoordinatePair(latitude, longitude);
  const swappedValid = isValidCoordinatePair(longitude, latitude);

  if (!directValid && !swappedValid) {
    return { latitude: null, longitude: null };
  }

  const normalizedCountryCode = (countryCode ?? "").toUpperCase();
  if (normalizedCountryCode === "CZ" && directValid && swappedValid) {
    const directInside = isWithinCzechiaBounds(latitude, longitude);
    const swappedInside = isWithinCzechiaBounds(longitude, latitude);

    if (!directInside && swappedInside) {
      return { latitude: longitude, longitude: latitude };
    }

    if (directInside && !swappedInside) {
      return { latitude, longitude };
    }
  }

  if (directValid) {
    return { latitude, longitude };
  }

  if (swappedValid) {
    return { latitude: longitude, longitude: latitude };
  }

  return { latitude: null, longitude: null };
}

/** Parses and validates contact address entries from API input payload. */
function parseAddressEntries(input: unknown): ContactAddressEntry[] {
  if (!Array.isArray(input)) {
    throw new Error("addresses must be an array");
  }

  if (input.length > MAX_ADDRESS_ENTRIES) {
    throw new Error(`addresses can contain at most ${MAX_ADDRESS_ENTRIES} entries`);
  }

  const parsed = input.map((item, index) => {
    if (!item || typeof item !== "object") {
      throw new Error(`addresses[${index}] must be an object`);
    }

    const maybeValue = (item as Record<string, unknown>)["value"];
    if (typeof maybeValue !== "string" || maybeValue.trim().length === 0) {
      throw new Error(`addresses[${index}].value is required`);
    }

    const maybeLatitude = (item as Record<string, unknown>)["latitude"];
    const maybeLongitude = (item as Record<string, unknown>)["longitude"];

    const latitude = parseCoordinateValue(maybeLatitude);
    const longitude = parseCoordinateValue(maybeLongitude);

    const normalizeNullableText = (value: unknown): string | null => {
      if (typeof value !== "string") {
        return null;
      }
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    };

    const countryCode = normalizeNullableText(
      (item as Record<string, unknown>)["addressCountryCode"],
    );
    const normalizedCoordinates = normalizeCoordinatePair(latitude, longitude, countryCode);

    return {
      addressCity: normalizeNullableText((item as Record<string, unknown>)["addressCity"]),
      addressCountry: normalizeNullableText((item as Record<string, unknown>)["addressCountry"]),
      addressCountryCode: countryCode,
      addressFormatted: normalizeNullableText(
        (item as Record<string, unknown>)["addressFormatted"],
      ),
      addressGeocodeSource: normalizeNullableText(
        (item as Record<string, unknown>)["addressGeocodeSource"],
      ) as ContactAddressEntry["addressGeocodeSource"],
      addressGranularity: normalizeAddressGranularity(
        (item as Record<string, unknown>)["addressGranularity"],
      ),
      addressLine1: normalizeNullableText((item as Record<string, unknown>)["addressLine1"]),
      addressLine2: normalizeNullableText((item as Record<string, unknown>)["addressLine2"]),
      addressPostalCode: normalizeNullableText(
        (item as Record<string, unknown>)["addressPostalCode"],
      ),
      addressState: normalizeNullableText((item as Record<string, unknown>)["addressState"]),
      addressStateCode: normalizeNullableText(
        (item as Record<string, unknown>)["addressStateCode"],
      ),
      geocodeConfidence: normalizeGeocodeConfidence(
        (item as Record<string, unknown>)["geocodeConfidence"],
      ),
      id: parseEntryId(item, `addresses[${index}]`),
      label: normalizeNullableText((item as Record<string, unknown>)["label"]),
      latitude: normalizedCoordinates.latitude,
      longitude: normalizedCoordinates.longitude,
      timezone: normalizeNullableText((item as Record<string, unknown>)["timezone"]),
      type: normalizeAddressType((item as Record<string, unknown>)["type"]),
      value: maybeValue.trim(),
    } as ContactAddressEntry;
  });

  return parsed;
}

/** Loads normalized address rows for people and merges them into contact-shaped objects. */
async function attachContactAddresses<T extends ContactWithId>(
  db: PrismaClient,
  userId: string,
  contacts: T[],
): Promise<Array<T & ContactWithAddresses>> {
  if (contacts.length === 0) {
    return [];
  }

  const personIds = contacts.map((contact) => contact.id);

  const addressRows = await db.peopleAddress.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { ...ADDRESS_SELECT, personId: true },
    where: { personId: { in: personIds }, userId },
  });

  const byPerson = new Map<string, ContactAddressEntry[]>();
  for (const contact of contacts) {
    byPerson.set(contact.id, []);
  }

  for (const row of addressRows) {
    const bucket = byPerson.get(row.personId);
    if (!bucket) {
      continue;
    }

    const normalizedCoordinates = normalizeCoordinatePair(
      row.latitude,
      row.longitude,
      row.addressCountryCode,
    );

    bucket.push({
      addressCity: row.addressCity,
      addressCountry: row.addressCountry,
      addressCountryCode: row.addressCountryCode,
      addressFormatted: row.addressFormatted,
      addressGeocodeSource: row.addressGeocodeSource as ContactAddressEntry["addressGeocodeSource"],
      addressGranularity: normalizeAddressGranularity(row.addressGranularity),
      addressLine1: row.addressLine1,
      addressLine2: row.addressLine2,
      addressPostalCode: row.addressPostalCode,
      addressState: row.addressState,
      addressStateCode: row.addressStateCode,
      geocodeConfidence: normalizeGeocodeConfidence(row.geocodeConfidence),
      id: row.id,
      label: row.label,
      latitude: normalizedCoordinates.latitude,
      longitude: normalizedCoordinates.longitude,
      timezone: row.timezone,
      type: normalizeAddressType(row.type),
      value: row.value,
    });
  }

  return contacts.map((contact) => ({
    ...contact,
    addresses: byPerson.get(contact.id) ?? [],
  }));
}

/** A stored row. Its enum-like fields are free text in the database. */
type AddressRow = Omit<
  ContactAddressEntry,
  "addressGeocodeSource" | "addressGranularity" | "geocodeConfidence" | "type"
> & {
  addressGeocodeSource: string | null;
  addressGranularity: string;
  geocodeConfidence: string | null;
  sortOrder: number;
  type: string;
};

const addressStore: ContactListStore<AddressRow> = {
  insert: (db, owner, rows) =>
    db.peopleAddress.createMany({ data: rows.map((row) => ({ ...row, ...owner })) }),
  load: (db, owner) =>
    db.peopleAddress.findMany({ select: { ...ADDRESS_SELECT, sortOrder: true }, where: owner }),
  remove: (db, owner, ids) => db.peopleAddress.deleteMany({ where: { ...owner, id: { in: ids } } }),
  table: "people_addresses",
  update: (db, owner, { id, ...data }) =>
    db.peopleAddress.updateMany({ data, where: { ...owner, id } }),
};

/** The fields that say where an address is. */
const PLACE_KEYS = [
  "addressCity",
  "addressCountry",
  "addressLine1",
  "addressPostalCode",
  "addressState",
  "latitude",
  "longitude",
  "value",
] as const;

/**
 * Drops the map pin lookup of addresses that now name another place. A lookup that still waits
 * stays when the address has no pin, and then uses the new text.
 */
async function dropOutdatedLookups(sw: SyncedWrite, addressIds: string[]): Promise<void> {
  await sw.db.addressGeocodeQueue.deleteMany({
    where: {
      addressId: { in: addressIds },
      OR: [{ status: { not: "pending" } }, { address: { latitude: { not: null } } }],
      userId: sw.userId,
    },
  });
}

/** Saves the addresses of a contact in the given order. See `saveContactList`. */
async function saveContactAddresses(
  sw: SyncedWrite,
  personId: string,
  addresses: ContactAddressEntry[],
): Promise<void> {
  const rows = addresses.map((address, sortOrder) => ({
    addressCity: address.addressCity,
    addressCountry: address.addressCountry,
    addressCountryCode: address.addressCountryCode,
    addressFormatted: address.addressFormatted,
    addressGeocodeSource: address.addressGeocodeSource,
    addressGranularity: address.addressGranularity,
    addressLine1: address.addressLine1,
    addressLine2: address.addressLine2,
    addressPostalCode: address.addressPostalCode,
    addressState: address.addressState,
    addressStateCode: address.addressStateCode,
    geocodeConfidence: address.geocodeConfidence,
    id: address.id,
    label: address.label,
    latitude: address.latitude,
    longitude: address.longitude,
    sortOrder,
    timezone: address.timezone,
    type: address.type,
    value: address.value,
  }));
  const changed = await saveContactList(sw, addressStore, personId, rows);
  const moved = changed.filter(({ after, before }) =>
    PLACE_KEYS.some((key) => after[key] !== before[key]),
  );
  if (moved.length > 0) {
    await dropOutdatedLookups(
      sw,
      moved.map(({ after }) => after.id),
    );
  }
}

export { attachContactAddresses, parseAddressEntries, saveContactAddresses };
