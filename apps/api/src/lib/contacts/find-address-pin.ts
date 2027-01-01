import type { ContactAddressGranularity } from "@bondery/schemas";
import { getGeocoder } from "../integrations/mapy.js";

/** The parts of a stored address that a lookup reads. */
interface AddressToLocate {
  addressCity: string | null;
  addressCountry: string | null;
  addressLine1: string | null;
  addressPostalCode: string | null;
  addressState: string | null;
  value: string;
}

interface AddressPin {
  country: string | null;
  countryCode: string | null;
  granularity: ContactAddressGranularity;
  latitude: number;
  /** Short place text, for example "Brno, South Moravian Region, CZ". */
  locationLabel: string | null;
  longitude: number;
  state: string | null;
  timezone: string | null;
}

function joinParts(...parts: (string | null)[]): string {
  return parts.filter(Boolean).join(", ");
}

async function findStreetPin(address: AddressToLocate): Promise<AddressPin | null> {
  const city = address.addressCity ?? "";
  const street = address.addressLine1 ?? "";
  // A text with no parts, such as a one-line address, is asked as it is.
  const query = street
    ? joinParts(street, city, address.addressState, address.addressCountry)
    : address.value;
  const geocoder = getGeocoder();
  const found = await geocoder.lookUpStreet(query, city);
  if (!found) {
    return null;
  }
  return {
    country: found.country,
    countryCode: found.countryCode,
    granularity: "address",
    latitude: found.lat,
    locationLabel: found.formattedLabel,
    longitude: found.lon,
    state: found.state,
    timezone: await geocoder.timezoneForCoordinates(found.lat, found.lon),
  };
}

/** The most exact area that the address names: its city, or its state or country without one. */
function namedArea(
  address: AddressToLocate,
): { granularity: ContactAddressGranularity; query: string } | null {
  const { addressCity, addressCountry, addressState } = address;
  if (addressCity) {
    return { granularity: "city", query: joinParts(addressCity, addressCountry) };
  }
  if (addressState) {
    return { granularity: "state", query: joinParts(addressState, addressCountry) };
  }
  return addressCountry ? { granularity: "country", query: addressCountry } : null;
}

/**
 * Finds the map point of an address: the street, or the city when the map service does not know
 * the street. An address with a street never falls back to a state or a country, because such a
 * pin says nothing.
 *
 * `null` means that the map service does not know the address. It throws when there was no answer.
 */
export async function findAddressPin(address: AddressToLocate): Promise<AddressPin | null> {
  const area = namedArea(address);
  if (address.addressLine1 || !area) {
    const street = await findStreetPin(address);
    if (street) {
      return street;
    }
  }
  if (!area || (address.addressLine1 && area.granularity !== "city")) {
    return null;
  }

  const place = await getGeocoder().lookUpPlace(area.query);
  return (
    place && {
      country: place.geo.country,
      countryCode: place.geo.countryCode,
      granularity: area.granularity,
      latitude: place.geo.lat,
      locationLabel: place.geo.formattedLabel,
      longitude: place.geo.lon,
      state: place.geo.state,
      timezone: place.timezone,
    }
  );
}

export type { AddressPin, AddressToLocate };
