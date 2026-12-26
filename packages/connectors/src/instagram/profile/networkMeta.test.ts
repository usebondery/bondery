import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FULL_RESPONSE,
  SPARSE_RESPONSE,
  UNRELATED_RESPONSE,
} from "#instagram/profile/__fixtures__/profileQuery.js";
import {
  extractProfileMetaFromResponse,
  getAddressPlace,
  isTargetRequest,
  type NetworkMetaPayload,
  parseNetworkMetaPayload,
} from "#instagram/profile/networkMeta.js";

describe("extractProfileMetaFromResponse", () => {
  it("reads every field of a full payload and prefers the HD picture", () => {
    assert.deepEqual(extractProfileMetaFromResponse(JSON.stringify(FULL_RESPONSE)), {
      addressStreet: "1 Test Street",
      category: "Bakery",
      cityName: "Exampleville",
      description: "Fresh bread, invented daily.",
      displayName: "Mira Example",
      photoUrl: "https://img.example/hd.jpg",
      username: "mira.example",
      zip: "12345",
    });
  });

  it("fills missing optional fields, and uses the username when the full name is empty", () => {
    assert.deepEqual(extractProfileMetaFromResponse(JSON.stringify(SPARSE_RESPONSE)), {
      addressStreet: "",
      category: "",
      cityName: "",
      description: "",
      displayName: "noor.example",
      photoUrl: "https://img.example/small.jpg",
      username: "noor.example",
      zip: "",
    });
  });

  it("finds the user node at any depth", () => {
    const nested = { a: [{ b: { c: FULL_RESPONSE.data } }] };
    assert.equal(extractProfileMetaFromResponse(JSON.stringify(nested))?.username, "mira.example");
  });

  it("returns null for an unrelated query", () => {
    assert.equal(extractProfileMetaFromResponse(JSON.stringify(UNRELATED_RESPONSE)), null);
    assert.equal(extractProfileMetaFromResponse("{}"), null);
  });

  it("returns null for malformed JSON", () => {
    assert.equal(extractProfileMetaFromResponse("{not json"), null);
    assert.equal(extractProfileMetaFromResponse(""), null);
  });
});

describe("isTargetRequest", () => {
  const url = "https://www.instagram.com/graphql/query";
  const variables = encodeURIComponent(JSON.stringify({ username: "mira.example" }));

  it("matches the friendly-name header", () => {
    assert.equal(
      isTargetRequest(url, "POST", { "x-fb-friendly-name": "PolarisProfilePageContentQuery" }),
      true,
    );
  });

  it("matches a fetch URL with a doc_id and a user variable", () => {
    assert.equal(isTargetRequest(`${url}?doc_id=1&variables=${variables}`, "GET", {}), true);
    const byId = encodeURIComponent(JSON.stringify({ user_id: "42" }));
    assert.equal(isTargetRequest(`${url}?doc_id=1&variables=${byId}`, "GET", undefined), true);
  });

  it("matches a query_hash URL, as an XHR carries it", () => {
    assert.equal(isTargetRequest(`${url}?query_hash=abc`, "GET", undefined), true);
  });

  it("rejects other operations, other paths, and variables that are not JSON", () => {
    assert.equal(isTargetRequest(url, "POST", { "x-fb-friendly-name": "OtherQuery" }), false);
    assert.equal(
      isTargetRequest(`${url}?doc_id=1&variables=${encodeURIComponent("{}")}`, "GET", {}),
      false,
    );
    assert.equal(isTargetRequest(`${url}?doc_id=1&variables=oops`, "GET", {}), false);
    assert.equal(
      isTargetRequest("https://www.instagram.com/api/v1/other?query_hash=abc", "GET", {}),
      false,
    );
    assert.equal(isTargetRequest("/graphql/query", "GET", {}), false);
  });
});

describe("getAddressPlace", () => {
  const base: NetworkMetaPayload = {
    addressStreet: "",
    category: "",
    cityName: "",
    description: "",
    displayName: "",
    photoUrl: "",
    username: "mira.example",
    zip: "",
  };

  it("joins street, city and zip", () => {
    assert.equal(
      getAddressPlace({
        ...base,
        addressStreet: "1 Test Street",
        cityName: "Exampleville",
        zip: "12345",
      }),
      "1 Test Street, Exampleville, 12345",
    );
  });

  it("skips blank parts and trims the rest", () => {
    assert.equal(
      getAddressPlace({ ...base, cityName: " Exampleville ", zip: "  " }),
      "Exampleville",
    );
  });

  it("returns undefined without meta or without an address", () => {
    assert.equal(getAddressPlace(null), undefined);
    assert.equal(getAddressPlace(base), undefined);
  });
});

describe("parseNetworkMetaPayload", () => {
  it("fills missing fields and uses the username as the display name", () => {
    assert.deepEqual(parseNetworkMetaPayload({ displayName: "", username: "mira.example" }), {
      addressStreet: "",
      category: "",
      cityName: "",
      description: "",
      displayName: "mira.example",
      photoUrl: "",
      username: "mira.example",
      zip: "",
    });
  });

  it("returns null for a value without a username", () => {
    assert.equal(parseNetworkMetaPayload(undefined), null);
    assert.equal(parseNetworkMetaPayload("text"), null);
    assert.equal(parseNetworkMetaPayload({ displayName: "Mira" }), null);
  });
});
