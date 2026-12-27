/**
 * Connector ops: baseline is one request, session reads Voyager me, enrich reads a fetched document.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { linkedInEnrichmentSchema } from "@bondery/schemas/bridge/linkedin";
import { parseHTML } from "linkedom";
import { createScriptedHost } from "#linkedin/__fixtures__/scriptedHost.js";
import { baseline, discover, enrich, session } from "#linkedin/ops.js";
import { createMemoryHost, withFakeTimers } from "#linkedin/scrape/__fixtures__/memoryHost.js";
import { loadFixture } from "#linkedin/scrape/__fixtures__/sectionHarness.js";

const DAY = 86_400_000;
const T = 1_700_000_000_000;

function baselineCursor(outcome: Awaited<ReturnType<typeof baseline>>) {
  if (!outcome.ok || !("watermarkMs" in outcome.result) || "connections" in outcome.result) {
    throw new Error("baseline did not return a cursor");
  }
  return outcome.result;
}

function signedIn(outcome: Awaited<ReturnType<typeof session>>) {
  if (!outcome.ok || !("status" in outcome.result) || outcome.result.status !== "signed_in") {
    throw new Error("session did not return the signed-in member");
  }
  return outcome.result;
}

function sessionStatus(outcome: Awaited<ReturnType<typeof session>>) {
  if (!outcome.ok || !("status" in outcome.result)) {
    throw new Error("session did not return a status");
  }
  return outcome.result.status;
}

function discoverResult(outcome: Awaited<ReturnType<typeof discover>>) {
  if (!outcome.ok || !("connections" in outcome.result)) {
    throw new Error("discover did not return connections");
  }
  return outcome.result;
}

function enrichment(outcome: Awaited<ReturnType<typeof enrich>>) {
  if (!outcome.ok || !("sections" in outcome.result)) {
    throw new Error("enrich did not return a profile");
  }
  return outcome.result;
}

function fullPage(): unknown {
  const included: unknown[] = [];
  const elements: string[] = [];
  for (let index = 0; index < 99; index += 1) {
    const urn = `urn:li:fsd_connection:row-${index}`;
    const profileUrn = `urn:li:fsd_profile:row-${index}`;
    elements.push(urn);
    included.push({
      "*connectedMemberResolutionResult": profileUrn,
      $type: "com.linkedin.voyager.dash.relationships.Connection",
      createdAt: T - index,
      entityUrn: urn,
    });
    included.push({
      $type: "com.linkedin.voyager.dash.identity.profile.Profile",
      entityUrn: profileUrn,
      firstName: "Nia",
      lastName: "Pell",
      publicIdentifier: `row-${index}`,
    });
  }
  elements.push("urn:li:fsd_connection:omar");
  included.push({
    "*connectedMemberResolutionResult": "urn:li:fsd_profile:omar",
    $type: "com.linkedin.voyager.dash.relationships.Connection",
    createdAt: T - 2 * DAY,
    entityUrn: "urn:li:fsd_connection:omar",
  });
  included.push({
    $type: "com.linkedin.voyager.dash.identity.profile.Profile",
    entityUrn: "urn:li:fsd_profile:omar",
    firstName: "Omar",
    lastName: "Voss",
    publicIdentifier: "omar-voss",
  });
  return { data: { "*elements": elements, paging: { count: 100, links: [], start: 0 } }, included };
}

function keptPage(): unknown {
  const included: unknown[] = [];
  const elements: string[] = [];
  for (let index = 0; index < 100; index += 1) {
    const urn = `urn:li:fsd_connection:kept-${index}`;
    const profileUrn = `urn:li:fsd_profile:kept-${index}`;
    elements.push(urn);
    included.push({
      "*connectedMemberResolutionResult": profileUrn,
      $type: "com.linkedin.voyager.dash.relationships.Connection",
      createdAt: T - index,
      entityUrn: urn,
    });
    included.push({
      $type: "com.linkedin.voyager.dash.identity.profile.Profile",
      entityUrn: profileUrn,
      firstName: "Nia",
      lastName: "Pell",
      publicIdentifier: `kept-${index}`,
    });
  }
  return { data: { "*elements": elements, paging: { count: 100, links: [], start: 0 } }, included };
}

describe("linkedin ops", () => {
  it("baseline makes exactly one request and stores urns above the watermark", async () => {
    const scripted = createScriptedHost({
      respond: (path) => {
        assert.equal(path.includes("sortType=RECENTLY_ADDED"), true);
        assert.equal(path.includes("count=100"), true);
        assert.equal(path.includes("start=0"), true);
        return { authRedirect: false, body: fullPage(), status: 200 };
      },
    });

    const outcome = await baseline(scripted.host);

    assert.equal(scripted.paths.length, 1);
    const cursor = baselineCursor(outcome);
    assert.equal(cursor.watermarkMs, T - DAY);
    assert.equal(cursor.recentUrns.length, 99);
    assert.equal(cursor.recentUrns.includes("urn:li:fsd_connection:row-0"), true);
    assert.equal(cursor.recentUrns.includes("urn:li:fsd_connection:omar"), false);
    assert.equal("connections" in cursor, false);
  });

  it("discover makes one request when the list is unchanged after baseline", async () => {
    const body = fullPage();
    const scripted = createScriptedHost({
      respond: (path) => {
        assert.equal(path.includes("start=100"), false);
        return { authRedirect: false, body, status: 200 };
      },
    });

    const cursor = baselineCursor(await baseline(scripted.host));
    const before = scripted.paths.length;
    const found = discoverResult(await discover(scripted.host, cursor));

    assert.equal(scripted.paths.length - before, 1);
    assert.equal(found.connections.length, 0);
    assert.equal(found.stopReason, "watermark");
    assert.equal(found.watermarkMs, cursor.watermarkMs);
  });

  it("discover keeps page 1 when the next page is throttled or a login wall", async () => {
    const page = keptPage();
    const stops = [
      { authRedirect: false, status: 429, stopReason: "throttled" },
      { authRedirect: true, status: 200, stopReason: "auth_required" },
    ] as const;
    for (const stop of stops) {
      let call = 0;
      const scripted = createScriptedHost({
        respond: () => {
          call += 1;
          if (call === 1) {
            return { authRedirect: false, body: page, status: 200 };
          }
          return { authRedirect: stop.authRedirect, body: null, status: stop.status };
        },
      });
      const input = { recentUrns: ["urn:li:fsd_connection:old"], watermarkMs: T - 2 * DAY };

      const found = discoverResult(await withFakeTimers(() => discover(scripted.host, input)));

      assert.equal(found.connections.length, 100);
      assert.equal(found.connections[0]?.handle, "kept-0");
      assert.equal(found.stopReason, stop.stopReason);
      assert.equal(found.watermarkMs, input.watermarkMs);
      assert.deepEqual(found.recentUrns, input.recentUrns);
      assert.equal(scripted.paths.length, 2);
    }
  });

  it("baseline on an empty page stores a null watermark", async () => {
    const scripted = createScriptedHost({
      respond: () => ({
        authRedirect: false,
        body: {
          data: { "*elements": [], paging: { count: 0, links: [], start: 0 } },
          included: [],
        },
        status: 200,
      }),
    });

    const outcome = await baseline(scripted.host);

    assert.equal(scripted.paths.length, 1);
    const cursor = baselineCursor(outcome);
    assert.equal(cursor.watermarkMs, null);
    assert.deepEqual(cursor.recentUrns, []);
  });

  it("session reads the member pointed at by *miniProfile", async () => {
    const scripted = createScriptedHost({
      respond: (path) => {
        assert.equal(path, "/voyager/api/me");
        return {
          authRedirect: false,
          body: {
            data: { "*miniProfile": "urn:li:fs_miniProfile:nia" },
            included: [
              {
                $type: "com.linkedin.voyager.identity.shared.MiniProfile",
                entityUrn: "urn:li:fs_miniProfile:decoy",
                firstName: "Decoy",
                lastName: "Person",
                publicIdentifier: "decoy-person",
              },
              {
                $type: "com.linkedin.voyager.identity.shared.MiniProfile",
                entityUrn: "urn:li:fs_miniProfile:nia",
                firstName: "Nia",
                lastName: "Pell",
                publicIdentifier: "nia-pell",
              },
            ],
          },
          status: 200,
        };
      },
    });

    const outcome = await session(scripted.host);

    const member = signedIn(outcome);
    assert.equal(member.displayName, "Nia Pell");
    assert.equal(member.publicIdentifier, "nia-pell");
  });

  it("session takes the smallest https picture of at least 100 px, else null", async () => {
    const photoOf = async (rootUrl: string, widths: number[]) => {
      const scripted = createScriptedHost({
        respond: () => ({
          authRedirect: false,
          body: {
            miniProfile: {
              firstName: "Nia",
              picture: {
                "com.linkedin.common.VectorImage": {
                  artifacts: widths.map((width) => ({
                    fileIdentifyingUrlPathSegment: `${width}.jpg`,
                    width,
                  })),
                  rootUrl,
                },
              },
              publicIdentifier: "nia-pell",
            },
          },
          status: 200,
        }),
      });
      return signedIn(await session(scripted.host)).photoUrl;
    };
    const cdn = "https://media.licdn.com/p_";

    assert.equal(await photoOf(cdn, [800, 50, 200, 100]), `${cdn}100.jpg`);
    assert.equal(await photoOf(cdn, [25, 50]), `${cdn}50.jpg`);
    assert.equal(await photoOf(cdn, []), null);
    assert.equal(await photoOf("http://media.licdn.com/p_", [100]), null);
  });

  it("session reports signed_out when the cookie is missing", async () => {
    const scripted = createScriptedHost({ csrfToken: null });
    const outcome = await session(scripted.host);
    assert.equal(scripted.paths.length, 0);
    assert.equal(sessionStatus(outcome), "signed_out");
  });

  it("session reports challenge on a checkpoint page", async () => {
    const scripted = createScriptedHost({
      csrfToken: null,
      referrer: "https://www.linkedin.com/checkpoint/challenge/abc",
    });
    const outcome = await session(scripted.host);
    assert.equal(sessionStatus(outcome), "challenge");
  });

  it("enrich scrapes the fetched profile document", async () => {
    const fixture = loadFixture("voyager-down");
    const { document } = parseHTML(fixture.html);
    const scripted = createScriptedHost({
      onGet: () => document as unknown as Document,
      respond: () => ({ authRedirect: false, body: null, status: 500 }),
    });

    const outcome = await withFakeTimers(() => enrich(scripted.host, fixture.handle));

    assert.equal(scripted.scrolls.length, 0);
    assert.equal(scripted.fetched.length, 1);
    assert.equal(scripted.fetched[0]?.includes(encodeURIComponent(fixture.handle)), true);
    const profile = enrichment(outcome);
    assert.equal(linkedInEnrichmentSchema.safeParse(profile).success, true);
    assert.equal(profile.firstName, "Soraya");
    assert.equal(profile.sections.identity, "ok");
    assert.equal(profile.sections.workHistory, "ok");
    assert.equal(profile.sections.location, "failed");
    assert.equal(profile.profileImageUrl?.includes("soraya.jpg"), true);
  });

  it("enrich sends no field that the reply schema does not name", async () => {
    const fixture = loadFixture("full");
    const { document } = parseHTML(fixture.html);
    const { host: voyagerHost } = createMemoryHost({ html: fixture.html, routes: fixture.routes });
    const scripted = createScriptedHost({ onGet: () => document as unknown as Document });
    const host = { ...scripted.host, voyager: voyagerHost.voyager };

    const outcome = await withFakeTimers(() => enrich(host, fixture.handle));

    const wire = JSON.parse(JSON.stringify(enrichment(outcome)));
    assert.equal(wire.workHistory.length > 0, true);
    assert.equal(wire.educationHistory.length > 0, true);
    // Zod drops unknown fields, and the Bridge rejects them. An equal result means there are none.
    assert.deepEqual(linkedInEnrichmentSchema.parse(wire), wire);
  });
});
