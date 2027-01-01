/**
 * The geocode cache, and what a deployment without a Mapy.com key may write to it.
 *
 * One rule is under test, and it is the one ADR 0038 section 9 asks for: a deployment with no
 * Mapy.com key writes **no** cache row. A `geocodeFound: false` row would outlive the missing
 * key, so every later import would read "no such place" from the cache and skip a place that an
 * operator's new key could now resolve.
 *
 * The cache delegate and `fetch` are both stubbed, so the test asserts what the code *attempts*
 * rather than what a database ends up holding. "Nothing was written" is the invariant, and a
 * call count states it directly.
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { loadTestEnv } from "../../test/load-test-env.js";
import { cachedGeocodeLinkedInLocation, getTimezoneForCoordinates } from "./mapy.js";
import { configureMapsClient } from "./mapy-client.js";
import { suggestPlaces } from "./mapy-suggest.js";

// The Prisma client is built lazily on first property access and refuses to build without a
// connection string. Nothing here connects: the delegate's methods are replaced before any call.
loadTestEnv();

const LOCATION = "Nowhere, Antarctica";

/** One recorded stub: the arguments of every call, and how to put the original back. */
type Stub = {
  calls: unknown[][];
  restore: () => void;
};

const activeStubs: Stub[] = [];

/**
 * Replaces one method on one object and records every call.
 *
 * `node:test`'s own `mock.method` does not survive `restoreAll` on a Prisma model delegate, so
 * the swap is done here, where the original is saved and put back by hand.
 */
function stub(
  target: Record<string, unknown>,
  name: string,
  // biome-ignore lint/suspicious/noExplicitAny: a stub stands in for any method shape
  implementation: (...args: any[]) => unknown,
): Stub {
  const original = target[name];
  const entry: Stub = {
    calls: [],
    restore: () => {
      target[name] = original;
    },
  };
  target[name] = (...args: unknown[]) => {
    entry.calls.push(args);
    return implementation(...args);
  };
  activeStubs.push(entry);
  return entry;
}

/** Stubs the cache read and write. A test counts the writes to prove it wrote nothing. */
function stubGeocodeCache(cached: unknown = null) {
  return {
    findFirst: stub(
      prisma.geocodeCache as unknown as Record<string, unknown>,
      "findFirst",
      async () => cached,
    ),
    upsert: stub(
      prisma.geocodeCache as unknown as Record<string, unknown>,
      "upsert",
      async () => ({}),
    ),
  };
}

/** Mapy.com answering a 200 with `body`. */
function stubUpstream(body: unknown): Stub {
  return stub(
    globalThis as unknown as Record<string, unknown>,
    "fetch",
    async () =>
      new Response(JSON.stringify(body), {
        headers: { "content-type": "application/json" },
        status: 200,
      }),
  );
}

/** Mapy.com knowing the place, with `timezone` deciding what its second endpoint does. */
function stubFoundPlace(timezone: () => Promise<Response>): Stub {
  return stub(globalThis as unknown as Record<string, unknown>, "fetch", async (url: string) =>
    url.includes("/v1/timezone/")
      ? timezone()
      : Response.json({ items: [{ name: "Prague", position: { lat: 50.08, lon: 14.42 } }] }),
  );
}

/** Mapy.com failing: an error status, or no answer before the deadline. */
const FAILURES: [string, () => Promise<Response>][] = [
  ["an error status", async () => new Response("busy", { status: 503 })],
  ["a timeout", () => Promise.reject(new DOMException("The operation timed out.", "TimeoutError"))],
];
/** Mapy.com answering "no match": a 200 with an empty item list. */
const stubEmptyUpstream = (): Stub => stubUpstream({ items: [] });

/** A cache row from the days when this deployment still held a key. */
const cachedPrague = {
  city: "Prague",
  country: "Czechia",
  countryCode: "CZ",
  geocodeFound: true,
  lat: 50.08,
  locationEwkt: "SRID=4326;POINT(14.42 50.08)",
  lon: 14.42,
  name: "Prague",
  state: null,
  stateCode: null,
  timezone: "Europe/Prague",
};

afterEach(() => {
  while (activeStubs.length > 0) {
    activeStubs.pop()?.restore();
  }
  configureMapsClient(null);
});

describe("cachedGeocodeLinkedInLocation without a Mapy.com key", () => {
  it("writes no cache row, so a later key fixes old rows on the next import", async () => {
    configureMapsClient(null);
    const cache = stubGeocodeCache();
    const upstream = stubEmptyUpstream();

    assert.equal(await cachedGeocodeLinkedInLocation(LOCATION), null);

    assert.equal(cache.upsert.calls.length, 0);
    assert.equal(upstream.calls.length, 0);
  });

  it("still reads coordinates a cached row already holds", async () => {
    // Existing coordinates stay readable. Nothing is deleted and nothing is hidden.
    configureMapsClient(null);
    const cache = stubGeocodeCache(cachedPrague);

    const result = await cachedGeocodeLinkedInLocation("Prague, Czechia");

    assert.equal(result?.geo.lat, 50.08);
    assert.equal(result?.timezone, "Europe/Prague");
    assert.equal(cache.upsert.calls.length, 0);
  });
});

describe("cachedGeocodeLinkedInLocation with a Mapy.com key", () => {
  it("remembers a miss, so a second import does not ask Mapy.com again", async () => {
    configureMapsClient({ apiKey: "test-key", baseUrl: "https://maps.invalid" });
    const cache = stubGeocodeCache();
    const upstream = stubEmptyUpstream();

    assert.equal(await cachedGeocodeLinkedInLocation(LOCATION), null);

    assert.equal(upstream.calls.length, 1);
    assert.equal(cache.upsert.calls.length, 1);
    const [written] = cache.upsert.calls[0] as [
      { create: { geocodeFound: boolean; placeKey: string } },
    ];
    assert.equal(written.create.geocodeFound, false);
    assert.equal(written.create.placeKey, LOCATION.toLowerCase());
  });

  for (const [failure, answer] of FAILURES) {
    it(`writes no cache row after ${failure}, so the next import asks again`, async () => {
      configureMapsClient({ apiKey: "test-key", baseUrl: "https://maps.invalid" });
      const cache = stubGeocodeCache();
      stub(globalThis as unknown as Record<string, unknown>, "fetch", answer);

      assert.equal(await cachedGeocodeLinkedInLocation(LOCATION), null);

      assert.equal(cache.upsert.calls.length, 0);
    });

    it(`keeps the coordinates but caches nothing when the time zone ends in ${failure}`, async () => {
      configureMapsClient({ apiKey: "test-key", baseUrl: "https://maps.invalid" });
      const cache = stubGeocodeCache();
      stubFoundPlace(answer);

      const result = await cachedGeocodeLinkedInLocation("Prague, Czechia");

      assert.equal(result?.geo.lat, 50.08);
      assert.equal(result?.timezone, null);
      assert.equal(cache.upsert.calls.length, 0);
    });
  }

  it("caches a place together with its time zone", async () => {
    configureMapsClient({ apiKey: "test-key", baseUrl: "https://maps.invalid" });
    const cache = stubGeocodeCache();
    stubFoundPlace(async () => Response.json({ timezone: { timezoneName: "Europe/Prague" } }));

    const result = await cachedGeocodeLinkedInLocation("Prague, Czechia");

    assert.equal(result?.timezone, "Europe/Prague");
    assert.equal(cache.upsert.calls.length, 1);
  });

  it("gives every request a deadline", async () => {
    configureMapsClient({ apiKey: "test-key", baseUrl: "https://maps.invalid" });
    stubGeocodeCache();
    const upstream = stubFoundPlace(async () => Response.json({}));

    await cachedGeocodeLinkedInLocation("Prague, Czechia");

    assert.equal(upstream.calls.length, 2);
    for (const [, init] of upstream.calls as [string, RequestInit][]) {
      assert.ok(init.signal instanceof AbortSignal);
    }
  });

  it("sends the configured key and base url, and nothing of its own", async () => {
    configureMapsClient({ apiKey: "test-key", baseUrl: "https://maps.invalid" });
    stubGeocodeCache();
    const upstream = stubEmptyUpstream();

    await cachedGeocodeLinkedInLocation(LOCATION);

    const [url] = upstream.calls[0] as [string];
    assert.equal(url.startsWith("https://maps.invalid/v1/geocode?"), true);
    assert.equal(new URL(url).searchParams.get("apikey"), "test-key");
  });
});

describe("responses of Mapy.com", () => {
  const configureKey = () =>
    configureMapsClient({ apiKey: "test-key", baseUrl: "https://maps.invalid" });

  it("reads the place from the regional parts", async () => {
    configureKey();
    stubGeocodeCache();
    stubUpstream({
      items: [
        {
          name: "Prague",
          position: { lat: 50.08, lon: 14.42 },
          regionalStructure: [
            { name: "Prague", type: "regional.municipality" },
            { isoCode: "CZ", name: "Czechia", type: "regional.country" },
          ],
          type: "regional.municipality",
          zip: 11_000,
        },
      ],
    });

    const place = await cachedGeocodeLinkedInLocation("Prague, Czechia");
    assert.deepEqual(
      [place?.geo.city, place?.geo.countryCode, place?.geo.lat, place?.geo.postalCode],
      ["Prague", "CZ", 50.08, null],
    );
  });

  it("gives no result for a response of another shape", async () => {
    configureKey();
    stubGeocodeCache();
    const upstream = stubUpstream({
      items: [{ position: { lat: "50.08", lon: 14.42 } }],
      timezone: "Europe/Prague",
    });

    assert.equal(await cachedGeocodeLinkedInLocation("Prague"), null);
    assert.equal(await getTimezoneForCoordinates(50.08, 14.42), null);
    assert.equal(upstream.calls.length, 2);
  });

  it("gives an empty list for suggestions of another shape", async () => {
    configureKey();
    const upstream = stubUpstream({ items: "none" });

    assert.deepEqual(await suggestPlaces("Prague", "place"), []);
    assert.equal(upstream.calls.length, 1);
  });
});
