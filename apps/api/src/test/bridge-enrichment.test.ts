/**
 * People a Bridge run enriches although it did not import them: the candidate list and failures.
 */
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { generateId } from "@bondery/helpers/ids";
import type { FastifyInstance } from "fastify";
import {
  bridgeHeaders,
  createBridgeApp,
  type DeviceBody,
  errorBody,
  issueTokens,
  type RunBody,
  resolveApiResourceIdentifiers,
} from "./bridge-device-harness.js";

const { provisionBridgeClient, resolveResourceId } = await import(
  "../lib/bootstrap/provision-oauth-clients.js"
);
const { createNativeSession, createTestUser, deleteOAuthClientsAndUsers } = await import(
  "./auth-test-harness.js"
);

const DAY_MS = 24 * 60 * 60 * 1000;

interface Bridge {
  accessToken: string;
  deviceId: string;
  runId: string;
  userId: string;
}

interface PersonInput {
  connectedAt?: Date;
  createdAt?: Date;
  handle: string;
  linkedin?: boolean;
  myself?: boolean;
}

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * DAY_MS);
}

async function addPerson(userId: string, input: PersonInput): Promise<string> {
  const person = await prisma.people.create({
    data: {
      createdAt: input.createdAt ?? new Date(),
      firstName: "Casey",
      myself: input.myself ?? false,
      userId,
    },
  });
  await prisma.peopleSocial.create({
    data: {
      connectedAt: input.connectedAt ?? null,
      handle: input.handle,
      personId: person.id,
      platform: "linkedin",
      userId,
    },
  });
  if (input.linkedin) {
    await prisma.peopleLinkedin.create({ data: { personId: person.id, userId } });
  }
  return person.id;
}

/** An earlier closed run of this user, with one enrichment item for each handle. */
async function addPastItems(
  bridge: Bridge,
  outcome: "enriched" | "failed",
  items: Array<{ createdAt: Date; handle: string; personId?: string }>,
): Promise<void> {
  const run = await prisma.bridgeRun.create({
    data: {
      connector: "linkedin",
      deviceId: bridge.deviceId,
      finishedAt: new Date(),
      id: generateId(),
      startedAt: daysAgo(1),
      status: "ok",
      trigger: "schedule",
      userId: bridge.userId,
    },
  });
  await prisma.bridgeRunItem.createMany({
    data: items.map((item) => ({ ...item, kind: "enrichment", outcome, runId: run.id })),
  });
}

function numbered(prefix: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => `${prefix}-${index}`);
}

describe("bridge enrichment of people the run did not import", () => {
  let app: FastifyInstance | undefined;
  const createdUserIds: string[] = [];

  before(async () => {
    await resolveResourceId();
    await provisionBridgeClient(resolveApiResourceIdentifiers());
    app = await createBridgeApp();
  });

  after(async () => {
    await app?.close();
    await deleteOAuthClientsAndUsers([], createdUserIds);
  });

  function requireApp(): FastifyInstance {
    if (!app) {
      throw new Error("test app was not created");
    }
    return app;
  }

  /** A signed-in user with one computer and one open run. */
  async function openRun(label: string): Promise<Bridge> {
    const server = requireApp();
    const user = await createTestUser(label);
    createdUserIds.push(user.id);
    const sessionToken = await createNativeSession(user.id);
    const tokens = await issueTokens(server, sessionToken, randomInt(1024, 65_535));
    const registered = await server.inject({
      headers: bridgeHeaders(tokens.access_token),
      method: "POST",
      payload: {
        appVersion: "0.1.0",
        installId: generateId(),
        name: "Studio Mac",
        platform: "macos",
      },
      url: "/bridge/devices",
    });
    assert.equal(registered.statusCode, 201, registered.body);
    const deviceId = (registered.json() as DeviceBody).device.id;
    const leased = await server.inject({
      headers: bridgeHeaders(tokens.access_token, deviceId),
      method: "POST",
      payload: { connector: "linkedin", trigger: "schedule" },
      url: "/bridge/runs",
    });
    assert.equal(leased.statusCode, 201, leased.body);
    const runId = (leased.json() as RunBody).run.id;
    return { accessToken: tokens.access_token, deviceId, runId, userId: user.id };
  }

  function getCandidates(bridge: Bridge, runId = bridge.runId) {
    return requireApp().inject({
      headers: bridgeHeaders(bridge.accessToken, bridge.deviceId),
      method: "GET",
      url: `/bridge/runs/${runId}/enrichment-candidates`,
    });
  }

  async function candidates(bridge: Bridge): Promise<string[]> {
    const response = await getCandidates(bridge);
    assert.equal(response.statusCode, 200, response.body);
    return (response.json() as { handles: string[] }).handles;
  }

  function post(bridge: Bridge, path: string, payload: object, runId = bridge.runId) {
    return requireApp().inject({
      headers: bridgeHeaders(bridge.accessToken, bridge.deviceId),
      method: "POST",
      payload,
      url: `/bridge/runs/${runId}/${path}`,
    });
  }

  it("lists newest connections first, then newest people", async () => {
    const bridge = await openRun("Candidate Order");
    await addPerson(bridge.userId, { createdAt: daysAgo(9), handle: "no-date-old" });
    await addPerson(bridge.userId, { connectedAt: daysAgo(30), handle: "connected-old" });
    await addPerson(bridge.userId, { createdAt: daysAgo(2), handle: "no-date-new" });
    await addPerson(bridge.userId, {
      connectedAt: daysAgo(3),
      createdAt: daysAgo(400),
      handle: "connected-new",
    });

    assert.deepEqual(await candidates(bridge), [
      "connected-new",
      "connected-old",
      "no-date-new",
      "no-date-old",
    ]);
  });

  it("leaves out myself, enriched people, other users, and handles it cannot write", async () => {
    const bridge = await openRun("Candidate Scope");
    const other = await openRun("Candidate Other");
    await addPerson(bridge.userId, { handle: "wanted" });
    await addPerson(bridge.userId, { handle: "my-own-card", myself: true });
    await addPerson(bridge.userId, { handle: "has-linkedin-data", linkedin: true });
    await addPerson(bridge.userId, { handle: "odalys-vrbov%C3%A1" });
    await addPerson(bridge.userId, { handle: "https://www.linkedin.com/company/acme" });
    await addPerson(bridge.userId, { handle: "h".repeat(101) });
    await addPerson(bridge.userId, { handle: "" });
    await addPerson(other.userId, { handle: "belongs-to-other" });

    assert.deepEqual(await candidates(bridge), ["wanted"]);
    assert.deepEqual(await candidates(other), ["belongs-to-other"]);
  });

  it("lists a shared handle once and one handle for each person", async () => {
    const bridge = await openRun("Candidate Unique");
    await addPerson(bridge.userId, { connectedAt: daysAgo(1), handle: "shared" });
    await addPerson(bridge.userId, { connectedAt: daysAgo(2), handle: "shared" });
    const personId = await addPerson(bridge.userId, {
      connectedAt: daysAgo(3),
      handle: "first-link",
    });
    await prisma.peopleSocial.create({
      data: {
        connectedAt: daysAgo(4),
        handle: "second-link",
        personId,
        platform: "linkedin",
        userId: bridge.userId,
      },
    });

    assert.deepEqual(await candidates(bridge), ["shared", "first-link"]);
  });

  it("uses the ledger of every run, but not of another user", async () => {
    const bridge = await openRun("Candidate Ledger");
    const other = await openRun("Candidate Ledger Other");
    const renamed = await addPerson(bridge.userId, { handle: "renamed-after-run" });
    await addPerson(bridge.userId, { handle: "empty-history" });
    await addPerson(bridge.userId, { handle: "failed-recently" });
    await addPerson(bridge.userId, { handle: "failed-long-ago" });
    await addPerson(bridge.userId, { handle: "done-by-other" });
    await addPastItems(bridge, "enriched", [
      { createdAt: daysAgo(80), handle: "empty-history" },
      { createdAt: daysAgo(80), handle: "name-before-run", personId: renamed },
    ]);
    await addPastItems(bridge, "failed", [
      { createdAt: daysAgo(29), handle: "failed-recently" },
      { createdAt: daysAgo(31), handle: "failed-long-ago" },
    ]);
    await addPastItems(other, "enriched", [{ createdAt: daysAgo(2), handle: "done-by-other" }]);

    assert.deepEqual(
      new Set(await candidates(bridge)),
      new Set(["done-by-other", "failed-long-ago"]),
    );
  });

  it("drops a person after an enrichment that found no history", async () => {
    const bridge = await openRun("Candidate Empty Profile");
    const personId = await addPerson(bridge.userId, { handle: "empty-profile" });
    assert.deepEqual(await candidates(bridge), ["empty-profile"]);

    const enriched = await post(bridge, "enrichments", {
      enrichment: {
        completeness: 1,
        firstName: "Casey",
        sections: {
          bio: "empty",
          education: "empty",
          identity: "ok",
          location: "empty",
          workHistory: "empty",
        },
      },
      handle: "empty-profile",
    });
    assert.equal(enriched.statusCode, 200, enriched.body);
    assert.equal(await prisma.peopleLinkedin.count({ where: { personId } }), 0);
    assert.deepEqual(await candidates(bridge), []);
  });

  it("returns no more than the run cap and the room left in it", async () => {
    const bridge = await openRun("Candidate Run Cap");
    for (const handle of numbered("person", 30)) {
      await addPerson(bridge.userId, { handle });
    }
    assert.equal((await candidates(bridge)).length, 25);

    await prisma.bridgeRunItem.createMany({
      data: numbered("used", 23).map((handle) => ({
        handle,
        kind: "enrichment",
        outcome: "enriched",
        runId: bridge.runId,
      })),
    });
    assert.equal((await candidates(bridge)).length, 2);

    await prisma.bridgeRunItem.createMany({
      data: numbered("last", 2).map((handle) => ({
        handle,
        kind: "enrichment",
        outcome: "failed",
        runId: bridge.runId,
      })),
    });
    assert.deepEqual(await candidates(bridge), []);
  });

  it("returns no more than the room left in 24 hours", async () => {
    const bridge = await openRun("Candidate Day Cap");
    for (const handle of numbered("person", 5)) {
      await addPerson(bridge.userId, { handle });
    }
    const recent = numbered("today", 67).map((handle) => ({ createdAt: new Date(), handle }));
    const older = numbered("older", 40).map((handle) => ({ createdAt: daysAgo(2), handle }));
    await addPastItems(bridge, "enriched", [...recent, ...older]);
    assert.equal((await candidates(bridge)).length, 3);

    await addPastItems(
      bridge,
      "failed",
      numbered("more", 3).map((handle) => ({ createdAt: new Date(), handle })),
    );
    assert.deepEqual(await candidates(bridge), []);
  });

  it("records a failure once and counts it", async () => {
    const bridge = await openRun("Failure Once");
    const personId = await addPerson(bridge.userId, { handle: "private-profile" });

    const first = await post(bridge, "enrichment-failures", { handle: "Private-Profile" });
    assert.equal(first.statusCode, 200, first.body);
    const { run } = first.json() as { run: { enriched: number; failed: number; id: string } };
    assert.equal(run.id, bridge.runId);
    assert.equal(run.failed, 1);
    assert.equal(run.enriched, 0);

    const repeat = await post(bridge, "enrichment-failures", { handle: "private-profile" });
    assert.equal(repeat.statusCode, 200, repeat.body);
    assert.equal((repeat.json() as { run: { failed: number } }).run.failed, 1);

    const items = await prisma.bridgeRunItem.findMany({ where: { runId: bridge.runId } });
    assert.deepEqual(
      items.map(({ handle, kind, outcome, personId: person }) => ({
        handle,
        kind,
        outcome,
        person,
      })),
      [{ handle: "private-profile", kind: "enrichment", outcome: "failed", person: personId }],
    );
    assert.deepEqual(await candidates(bridge), []);
  });

  it("counts failures against the run cap", async () => {
    const bridge = await openRun("Failure Cap");
    await addPerson(bridge.userId, { handle: "one-too-many" });
    await prisma.bridgeRunItem.createMany({
      data: numbered("failed", 25).map((handle) => ({
        handle,
        kind: "enrichment",
        outcome: "failed",
        runId: bridge.runId,
      })),
    });

    const overflow = await post(bridge, "enrichment-failures", { handle: "one-too-many" });
    assert.equal(overflow.statusCode, 422, overflow.body);
    assert.equal(errorBody(overflow).error.code, "bridge_run_limit_reached");
  });

  it("rejects a failure for a handle this user does not have", async () => {
    const bridge = await openRun("Failure Unknown");
    const other = await openRun("Failure Other");
    await addPerson(other.userId, { handle: "belongs-to-other" });

    for (const handle of ["nobody", "belongs-to-other"]) {
      const response = await post(bridge, "enrichment-failures", { handle });
      assert.equal(response.statusCode, 404, response.body);
      assert.equal(errorBody(response).error.code, "contact_not_found");
    }
    assert.equal(await prisma.bridgeRunItem.count({ where: { runId: bridge.runId } }), 0);
  });

  it("hides another user's run and rejects a closed run", async () => {
    const bridge = await openRun("Run Guard");
    const other = await openRun("Run Guard Other");
    await addPerson(bridge.userId, { handle: "casey-quinn" });
    const body = { handle: "casey-quinn" };

    const hidden = [
      await getCandidates(bridge, other.runId),
      await post(bridge, "enrichment-failures", body, other.runId),
    ];
    for (const response of hidden) {
      assert.equal(response.statusCode, 404, response.body);
      assert.equal(errorBody(response).error.code, "bridge_run_not_found");
    }

    await prisma.bridgeRun.update({ data: { status: "ok" }, where: { id: bridge.runId } });
    const closed = [await getCandidates(bridge), await post(bridge, "enrichment-failures", body)];
    for (const response of closed) {
      assert.equal(response.statusCode, 409, response.body);
      assert.equal(errorBody(response).error.code, "bridge_run_not_running");
    }
  });
});
