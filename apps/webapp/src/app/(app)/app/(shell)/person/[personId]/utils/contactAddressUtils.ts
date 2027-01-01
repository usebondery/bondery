import type { ContactAddressEntry } from "@bondery/schemas";

export interface ContactAddressSavePayload {
  addresses: ContactAddressEntry[];
  forceLocation?: boolean;
  locationOnly?: boolean;
  suggestedLocation: {
    location: string;
    latitude: number | null;
    longitude: number | null;
  } | null;
  timezone?: string;
  timezoneOnly?: boolean;
}

export function hasValidCoordinates(latitude: number | null, longitude: number | null): boolean {
  if (latitude === null || longitude === null) {
    return false;
  }

  return Number.isFinite(latitude) && Number.isFinite(longitude);
}
