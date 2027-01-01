import type { AddressPin } from "../../../lib/contacts/find-address-pin.js";
import { setPersonLocationWithDb } from "../../../lib/data/contact-rpc.js";
import type { SyncedWrite } from "../../../lib/sync/synced-write.js";

/** What `putAddressOnMap` must know of the stored address. */
interface StoredAddress {
  addressCountry: string | null;
  addressCountryCode: string | null;
  addressState: string | null;
  id: string;
  personId: string;
  timezone: string | null;
}

/** Locks the contacts, in one fixed order, so that no other writer changes their addresses. */
async function lockPeople(sw: SyncedWrite, personIds: string[]): Promise<void> {
  await sw.db.$queryRaw`
    SELECT id FROM people
    WHERE id = ANY(${personIds}::uuid[]) AND user_id = ${sw.userId}::uuid
    ORDER BY id
    FOR UPDATE
  `;
}

/**
 * Gives a stored address its map point. The text that the user wrote stays as it is. The pin fills
 * only the parts that are empty.
 *
 * A contact with no place of its own gets this one too, so it shows on the map of people.
 * The caller holds the row lock of the contact.
 */
async function putAddressOnMap(
  sw: SyncedWrite,
  address: StoredAddress,
  pin: AddressPin,
): Promise<void> {
  await sw.db.peopleAddress.updateMany({
    data: {
      addressCountry: address.addressCountry ?? pin.country,
      addressCountryCode: address.addressCountryCode ?? pin.countryCode,
      addressGeocodeSource: "mapy.com",
      addressGranularity: pin.granularity,
      addressState: address.addressState ?? pin.state,
      geocodeConfidence: pin.granularity === "address" ? "verified" : "unverifiable",
      latitude: pin.latitude,
      longitude: pin.longitude,
      timezone: address.timezone ?? pin.timezone,
    },
    where: { id: address.id, userId: sw.userId },
  });
  sw.touch("people_addresses", [address.id]);

  const person = await sw.db.people.findFirst({
    select: { latitude: true, location: true, timezone: true },
    where: { id: address.personId, userId: sw.userId },
  });
  if (!person || person.latitude !== null || person.location) {
    return;
  }
  await setPersonLocationWithDb(sw.db, sw.userId, address.personId, pin.latitude, pin.longitude);
  await sw.db.people.updateMany({
    data: { location: pin.locationLabel, timezone: person.timezone ?? pin.timezone },
    where: { id: address.personId, userId: sw.userId },
  });
  sw.touch("people", [address.personId]);
}

export type { StoredAddress };
export { lockPeople, putAddressOnMap };
