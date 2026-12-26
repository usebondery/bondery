import { firstNonEmpty } from "#shared/text.js";

/** The GraphQL operation Instagram runs when a profile page loads. */
const TARGET_FRIENDLY_NAME = "PolarisProfilePageContentQuery";

interface GraphqlUserNode {
  address_street?: string;
  biography?: string;
  category?: string;
  city_name?: string;
  full_name?: string;
  hd_profile_pic_url_info?: {
    url?: string;
  };
  profile_pic_url?: string;
  username?: string;
  zip?: string;
  [key: string]: unknown;
}

/** Profile fields read from Instagram's own GraphQL response. Absent fields are empty strings. */
interface NetworkMetaPayload {
  addressStreet: string;
  category: string;
  cityName: string;
  description: string;
  displayName: string;
  photoUrl: string;
  username: string;
  zip: string;
}

/** Finds the first object in a JSON tree that looks like a profile user node. */
function findUser(value: unknown): GraphqlUserNode | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as GraphqlUserNode;

  if (
    record.username &&
    typeof record.username === "string" &&
    (record.full_name !== undefined ||
      record.biography !== undefined ||
      record.profile_pic_url !== undefined)
  ) {
    return record;
  }

  for (const key of Object.keys(record)) {
    const found = findUser(record[key]);
    if (found) {
      return found;
    }
  }

  return null;
}

/**
 * Reads the profile fields out of a GraphQL response body.
 * Returns `null` for malformed JSON and for a response without a user node.
 */
function extractProfileMetaFromResponse(jsonString: string): NetworkMetaPayload | null {
  try {
    const user = findUser(JSON.parse(jsonString));
    if (!user?.username) {
      return null;
    }

    return {
      addressStreet: user.address_street ?? "",
      category: user.category ?? "",
      cityName: user.city_name ?? "",
      description: user.biography ?? "",
      displayName: firstNonEmpty(user.full_name) ?? user.username,
      photoUrl: firstNonEmpty(user.hd_profile_pic_url_info?.url, user.profile_pic_url) ?? "",
      username: user.username,
      zip: user.zip ?? "",
    };
  } catch {
    return null;
  }
}

/**
 * True for a request that carries the profile query: by its friendly-name header, or by a
 * `/graphql/query` URL that has a `doc_id` with a user variable, or a `query_hash`.
 */
function isTargetRequest(
  url: string,
  _method: string,
  headers: Record<string, string> | undefined,
): boolean {
  if (!url.includes("/graphql/query")) {
    return false;
  }

  if ((headers?.["x-fb-friendly-name"] ?? "") === TARGET_FRIENDLY_NAME) {
    return true;
  }

  try {
    const { searchParams } = new URL(url);
    const docId = searchParams.get("doc_id");
    const variables = searchParams.get("variables");

    if (docId && variables) {
      try {
        const parsed = JSON.parse(variables);
        if (parsed.username || parsed.user_id) {
          return true;
        }
      } catch {
        // `variables` is not JSON, so it does not name a user. Fall through to `query_hash`.
      }
    }

    if (searchParams.get("query_hash")) {
      return true;
    }
  } catch {
    // The URL is relative or malformed, so it is not the profile query.
  }

  return false;
}

/**
 * Joins the address parts of the meta into one line, or returns `undefined` when none is set.
 */
function getAddressPlace(meta: NetworkMetaPayload | null): string | undefined {
  if (!meta) {
    return undefined;
  }

  const addressParts = [meta.addressStreet, meta.cityName, meta.zip]
    .map((value) => value.trim())
    .filter(Boolean);

  return addressParts.length === 0 ? undefined : addressParts.join(", ");
}

/**
 * Validates a payload that crossed a trust boundary, such as a `postMessage` from the page's MAIN
 * world, and fills the fields it left out. Returns `null` when the value has no username.
 */
function parseNetworkMetaPayload(value: unknown): NetworkMetaPayload | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const payload = value as Partial<NetworkMetaPayload>;
  if (!payload.username) {
    return null;
  }

  return {
    addressStreet: payload.addressStreet ?? "",
    category: payload.category ?? "",
    cityName: payload.cityName ?? "",
    description: payload.description ?? "",
    displayName: firstNonEmpty(payload.displayName) ?? payload.username,
    photoUrl: payload.photoUrl ?? "",
    username: payload.username,
    zip: payload.zip ?? "",
  };
}

export type { NetworkMetaPayload };
export {
  extractProfileMetaFromResponse,
  getAddressPlace,
  isTargetRequest,
  parseNetworkMetaPayload,
};
