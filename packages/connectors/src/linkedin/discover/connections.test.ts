/**
 * Connection discovery: element order, the watermark, the overlap set and the page cap.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createScriptedHost } from "#linkedin/__fixtures__/scriptedHost.js";
import { discoverConnections } from "#linkedin/discover/connections.js";
import { withFakeTimers } from "#linkedin/scrape/__fixtures__/memoryHost.js";
import type { VoyagerJsonResponse } from "#linkedin/scrape/transport/types.js";

const DAY = 86_400_000;
const T = 1_700_000_000_000;

interface Person {
  createdAt: number;
  firstName: string;
  handle: string;
  headline?: unknown;
  lastName: string;
  photo?: boolean;
  urn: string;
}

function connectionPage(people: readonly Person[], shuffle: boolean): unknown {
  const included: unknown[] = [];
  for (const item of people) {
    const profileUrn = `urn:li:fsd_profile:${item.handle}`;
    included.push({
      "*connectedMemberResolutionResult": profileUrn,
      $type: "com.linkedin.voyager.dash.relationships.Connection",
      createdAt: item.createdAt,
      entityUrn: item.urn,
    });
    const profile: Record<string, unknown> = {
      $type: "com.linkedin.voyager.dash.identity.profile.Profile",
      entityUrn: profileUrn,
      firstName: item.firstName,
      headline: item.headline ?? null,
      lastName: item.lastName,
      publicIdentifier: item.handle,
    };
    if (item.photo) {
      profile["profilePicture"] = {
        vectorImage: {
          artifacts: [
            { fileIdentifyingUrlPathSegment: "/100.jpg", width: 100 },
            { fileIdentifyingUrlPathSegment: "/400.jpg", width: 400 },
          ],
          rootUrl: "https://media.example.test/photo",
        },
      };
    }
    included.push(profile);
  }
  if (shuffle) {
    included.reverse();
  }
  return {
    data: {
      "*elements": people.map((item) => item.urn),
      paging: { count: 100, links: [], start: 0 },
    },
    included,
  };
}

function crowd(createdAt: number, count: number, prefix: string): Person[] {
  const people: Person[] = [];
  for (let index = 0; index < count; index += 1) {
    people.push({
      createdAt: createdAt - index,
      firstName: "Nia",
      handle: `${prefix}-${index}`,
      lastName: "Pell",
      urn: `urn:li:fsd_connection:${prefix}-${index}`,
    });
  }
  return people;
}

function ok(body: unknown): VoyagerJsonResponse {
  return { authRedirect: false, body, status: 200 };
}

function hasSort(path: string): boolean {
  return path.includes("sortType=RECENTLY_ADDED") && path.includes("count=100");
}

function startOf(path: string): string {
  if (path.includes("start=200")) {
    return "200";
  }
  if (path.includes("start=100")) {
    return "100";
  }
  if (path.includes("start=0")) {
    return "0";
  }
  return path;
}

describe("discoverConnections", () => {
  it("follows *elements when included is shuffled", async () => {
    const people: Person[] = [
      {
        createdAt: T,
        firstName: "Nia",
        handle: "nia-pell",
        headline: "Keeps the west gate",
        lastName: "Pell",
        photo: true,
        urn: "urn:li:fsd_connection:nia",
      },
      {
        createdAt: T - 1,
        firstName: "Omar",
        handle: "omar-voss",
        headline: { text: "Draws the maps" },
        lastName: "Voss",
        urn: "urn:li:fsd_connection:omar",
      },
      {
        createdAt: T - 2,
        firstName: "Leda",
        handle: "leda-cho",
        lastName: "Cho",
        urn: "urn:li:fsd_connection:leda",
      },
    ];
    const scripted = createScriptedHost({
      respond: () => ok(connectionPage(people, true)),
    });

    const found = await discoverConnections(scripted.host, { recentUrns: [], watermarkMs: 0 });

    assert.deepEqual(
      found.connections.map((item) => item.handle),
      ["nia-pell", "omar-voss", "leda-cho"],
    );
    assert.equal(found.connections[0]?.headline, "Keeps the west gate");
    assert.equal(found.connections[0]?.photoUrl, "https://media.example.test/photo/400.jpg");
    assert.equal(found.connections[0]?.connectedAt, new Date(T).toISOString());
    assert.equal(found.connections[0]?.firstName, "Nia");
    assert.equal(found.connections[0]?.lastName, "Pell");
    assert.equal(found.connections[1]?.headline, "Draws the maps");
    assert.equal(found.status, "ok");
    assert.equal(found.stopReason, "end_of_list");
    assert.equal(scripted.paths.length, 1);
    assert.equal(hasSort(scripted.paths[0] ?? ""), true);
  });

  it("stops at the first createdAt at or below the watermark", async () => {
    const people: Person[] = [
      {
        createdAt: T,
        firstName: "Nia",
        handle: "nia-pell",
        lastName: "Pell",
        urn: "urn:li:fsd_connection:nia",
      },
      {
        createdAt: T - DAY,
        firstName: "Omar",
        handle: "omar-voss",
        lastName: "Voss",
        urn: "urn:li:fsd_connection:omar",
      },
      {
        createdAt: T - 2 * DAY,
        firstName: "Leda",
        handle: "leda-cho",
        lastName: "Cho",
        urn: "urn:li:fsd_connection:leda",
      },
    ];
    const scripted = createScriptedHost({
      respond: (path) => {
        assert.equal(path.includes("start=100"), false);
        return ok(connectionPage(people, false));
      },
    });

    const found = await discoverConnections(scripted.host, {
      recentUrns: [],
      watermarkMs: T - DAY,
    });

    assert.deepEqual(
      found.connections.map((item) => item.handle),
      ["nia-pell"],
    );
    assert.equal(found.stopReason, "watermark");
    assert.equal(found.watermarkMs, T - DAY);
    assert.deepEqual(found.recentUrns, ["urn:li:fsd_connection:nia"]);
    assert.equal(scripted.paths.length, 1);
  });

  it("skips recentUrns and does not stop on an overlap urn", async () => {
    const people: Person[] = [
      {
        createdAt: T,
        firstName: "Nia",
        handle: "nia-pell",
        lastName: "Pell",
        urn: "urn:li:fsd_connection:nia",
      },
      {
        createdAt: T - DAY / 2,
        firstName: "Omar",
        handle: "omar-voss",
        lastName: "Voss",
        urn: "urn:li:fsd_connection:omar",
      },
      {
        createdAt: T - DAY,
        firstName: "Leda",
        handle: "leda-cho",
        lastName: "Cho",
        urn: "urn:li:fsd_connection:leda",
      },
      {
        createdAt: T - 1000,
        firstName: "Ivo",
        handle: "ivo-brent",
        lastName: "Brent",
        urn: "urn:li:fsd_connection:ivo",
      },
      {
        createdAt: T - 2 * DAY,
        firstName: "Sera",
        handle: "sera-quill",
        lastName: "Quill",
        urn: "urn:li:fsd_connection:sera",
      },
    ];
    const scripted = createScriptedHost({
      respond: () => ok(connectionPage(people, true)),
    });

    const found = await discoverConnections(scripted.host, {
      recentUrns: ["urn:li:fsd_connection:omar", "urn:li:fsd_connection:leda"],
      watermarkMs: T - DAY,
    });

    assert.deepEqual(
      found.connections.map((item) => item.handle),
      ["nia-pell", "ivo-brent"],
    );
    assert.equal(found.stopReason, "watermark");
    assert.equal(scripted.paths.length, 1);
  });

  it("stops after 3 pages", async () => {
    const pages = [crowd(T, 100, "p0"), crowd(T - 1000, 100, "p1"), crowd(T - 2000, 100, "p2")];
    let call = 0;
    const scripted = createScriptedHost({
      respond: (path) => {
        const page = pages[call];
        call += 1;
        assert.equal(path.includes("start=300"), false);
        assert.equal(hasSort(path), true);
        return ok(connectionPage(page ?? [], false));
      },
    });

    const found = await withFakeTimers(() =>
      discoverConnections(scripted.host, { recentUrns: [], watermarkMs: 0 }),
    );

    assert.equal(found.stopReason, "page_cap");
    assert.equal(found.connections.length, 300);
    assert.equal(found.connections[0]?.handle, "p0-0");
    assert.equal(found.connections[299]?.handle, "p2-99");
    assert.deepEqual(
      scripted.paths.map((path) => startOf(path)),
      ["0", "100", "200"],
    );
  });

  it("keeps earlier pages when a later page is throttled", async () => {
    for (const status of [429, 999] as const) {
      let call = 0;
      const scripted = createScriptedHost({
        respond: () => {
          call += 1;
          if (call === 1) {
            return ok(connectionPage(crowd(T, 100, "kept"), false));
          }
          return { authRedirect: false, body: null, status };
        },
      });

      const found = await withFakeTimers(() =>
        discoverConnections(scripted.host, {
          recentUrns: ["urn:li:fsd_connection:old"],
          watermarkMs: T - DAY,
        }),
      );

      assert.equal(found.status, "throttled");
      assert.equal(found.stopReason, "throttled");
      assert.equal(found.connections.length, 100);
      assert.equal(found.connections[0]?.handle, "kept-0");
      assert.equal(found.watermarkMs, T - DAY);
      assert.deepEqual(found.recentUrns, ["urn:li:fsd_connection:old"]);
      assert.equal(scripted.paths.length, 2);
      assert.equal(found.detail, `LinkedIn answered ${status}.`);
    }
  });

  it("keeps earlier pages when a later page redirects to a login wall", async () => {
    let call = 0;
    const scripted = createScriptedHost({
      respond: () => {
        call += 1;
        if (call === 1) {
          return ok(connectionPage(crowd(T, 100, "kept"), false));
        }
        return { authRedirect: true, body: null, status: 200 };
      },
    });

    const found = await withFakeTimers(() =>
      discoverConnections(scripted.host, { recentUrns: [], watermarkMs: 0 }),
    );

    assert.equal(found.status, "auth_required");
    assert.equal(found.stopReason, "auth_required");
    assert.equal(found.connections.length, 100);
    assert.equal(found.watermarkMs, 0);
    assert.deepEqual(found.recentUrns, []);
    assert.equal(scripted.paths.length, 2);
  });

  it("imports nothing when the watermark is null", async () => {
    const people: Person[] = [
      {
        createdAt: T,
        firstName: "Nia",
        handle: "nia-pell",
        lastName: "Pell",
        urn: "urn:li:fsd_connection:nia",
      },
      {
        createdAt: T - 2 * DAY,
        firstName: "Omar",
        handle: "omar-voss",
        lastName: "Voss",
        urn: "urn:li:fsd_connection:omar",
      },
    ];
    const scripted = createScriptedHost({
      respond: () => ok(connectionPage(people, true)),
    });

    const found = await discoverConnections(scripted.host, { recentUrns: [], watermarkMs: null });

    assert.deepEqual(found.connections, []);
    assert.equal(found.watermarkMs, T - DAY);
    assert.deepEqual(found.recentUrns, ["urn:li:fsd_connection:nia"]);
    assert.equal(scripted.paths.length, 1);
  });
});
