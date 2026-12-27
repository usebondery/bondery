/**
 * Bridge connection and enrichment writes, caps, replay, and the finish event.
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
  type TokenPair,
} from "./bridge-device-harness.js";

const { provisionBridgeClient, resolveResourceId } = await import(
  "../lib/bootstrap/provision-oauth-clients.js"
);
const { createNativeSession, createTestUser, deleteOAuthClientsAndUsers } = await import(
  "./auth-test-harness.js"
);
const {
  disableProductEventCaptureForTests,
  enableProductEventCaptureForTests,
  productEventsCapturedForTests,
} = await import("../services/analytics/posthog-capture.js");

const CONNECTED_AT = "2026-12-14T08:00:00.000Z";

interface RunCounters {
  discovered: number;
  enriched: number;
  failed: number;
  imported: number;
  status: string;
}

function connection(handle: string, firstName: string, lastName: string) {
  return {
    connectedAt: CONNECTED_AT,
    firstName,
    handle,
    headline: "Builder",
    lastName,
    photoUrl: null,
  };
}

function enrichment(handle: string) {
  return {
    enrichment: {
      completeness: 1,
      firstName: "Casey",
      linkedinBio: "Builds bridges.",
      middleName: "Lee",
      sections: {
        bio: "ok",
        education: "empty",
        identity: "ok",
        location: "empty",
        workHistory: "empty",
      },
    },
    handle,
  };
}

async function changelogBatches(userId: string): Promise<number> {
  const rows = await prisma.syncChangeLog.findMany({
    select: { serverSequence: true },
    where: { userId },
  });
  return new Set(rows.map((row) => row.serverSequence.toString())).size;
}

describe("bridge ingestion", () => {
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
    assert.ok(app);
    if (!app) {
      throw new Error("test app was not created");
    }
    return app;
  }

  async function signIn(label: string): Promise<{ tokens: TokenPair; userId: string }> {
    const server = requireApp();
    const user = await createTestUser(label);
    createdUserIds.push(user.id);
    const sessionToken = await createNativeSession(user.id);
    const tokens = await issueTokens(server, sessionToken, randomInt(1024, 65_535));
    return { tokens, userId: user.id };
  }

  async function register(accessToken: string, name: string): Promise<string> {
    const response = await requireApp().inject({
      headers: bridgeHeaders(accessToken),
      method: "POST",
      payload: {
        appVersion: "0.1.0",
        installId: generateId(),
        name,
        platform: "macos",
      },
      url: "/bridge/devices",
    });
    assert.equal(response.statusCode, 201, response.body);
    return (response.json() as DeviceBody).device.id;
  }

  async function lease(accessToken: string, deviceId: string): Promise<string> {
    const response = await requireApp().inject({
      headers: bridgeHeaders(accessToken, deviceId),
      method: "POST",
      payload: { connector: "linkedin", trigger: "manual" },
      url: "/bridge/runs",
    });
    assert.equal(response.statusCode, 201, response.body);
    return (response.json() as RunBody).run.id;
  }

  async function postConnections(
    accessToken: string,
    deviceId: string,
    runId: string,
    handles: Array<{ firstName: string; handle: string; lastName: string }>,
  ) {
    return requireApp().inject({
      headers: bridgeHeaders(accessToken, deviceId),
      method: "POST",
      payload: {
        connections: handles.map((item) => connection(item.handle, item.firstName, item.lastName)),
      },
      url: `/bridge/runs/${runId}/connections`,
    });
  }

  async function postEnrichment(
    accessToken: string,
    deviceId: string,
    runId: string,
    handle: string,
  ) {
    return requireApp().inject({
      headers: bridgeHeaders(accessToken, deviceId),
      method: "POST",
      payload: enrichment(handle),
      url: `/bridge/runs/${runId}/enrichments`,
    });
  }

  async function assertCountersMatchItems(runId: string): Promise<RunCounters> {
    const run = await prisma.bridgeRun.findUniqueOrThrow({ where: { id: runId } });
    const items = await prisma.bridgeRunItem.findMany({ where: { runId } });
    const connections = items.filter((item) => item.kind === "connection");
    assert.equal(run.discovered, connections.length);
    assert.equal(
      run.imported,
      connections.filter((item) => item.outcome === "created" || item.outcome === "existed").length,
    );
    assert.equal(run.enriched, items.filter((item) => item.outcome === "enriched").length);
    assert.equal(run.failed, items.filter((item) => item.outcome === "failed").length);
    return run;
  }

  it("replays a connection batch without new rows, counts, or changelog batches", async () => {
    const { tokens, userId } = await signIn("Casey Quinn");
    const deviceId = await register(tokens.access_token, "Studio Mac");
    const runId = await lease(tokens.access_token, deviceId);
    const batch = [
      { firstName: "Casey", handle: "Casey-Quinn", lastName: "Quinn" },
      { firstName: "Casey", handle: "casey-quinn", lastName: "Quinn" },
      { firstName: "Jordan", handle: "jordan-blake", lastName: "Blake" },
    ];
    const batchesBefore = await changelogBatches(userId);

    const first = await postConnections(tokens.access_token, deviceId, runId, batch);
    assert.equal(first.statusCode, 200, first.body);
    const imported = first.json() as RunBody & { run: RunCounters };
    assert.equal(imported.run.discovered, 2);
    assert.equal(imported.run.imported, 2);
    const afterFirst = await changelogBatches(userId);
    assert.ok(afterFirst > batchesBefore);
    const people = await prisma.people.count({ where: { userId } });

    const replay = await postConnections(tokens.access_token, deviceId, runId, batch);
    assert.equal(replay.statusCode, 200, replay.body);
    const again = replay.json() as RunBody & { run: RunCounters };
    assert.equal(again.run.discovered, 2);
    assert.equal(again.run.imported, 2);
    assert.equal(await changelogBatches(userId), afterFirst);
    assert.equal(await prisma.people.count({ where: { userId } }), people);
    assert.equal(await prisma.bridgeRunItem.count({ where: { runId } }), 2);
    await assertCountersMatchItems(runId);
  });

  it("replays an enrichment without a second changelog batch", async () => {
    const { tokens, userId } = await signIn("Jordan Blake");
    const deviceId = await register(tokens.access_token, "Studio Mac");
    const runId = await lease(tokens.access_token, deviceId);
    const imported = await postConnections(tokens.access_token, deviceId, runId, [
      { firstName: "Riley", handle: "riley-chen", lastName: "Chen" },
    ]);
    assert.equal(imported.statusCode, 200, imported.body);
    const batchesBefore = await changelogBatches(userId);

    const first = await postEnrichment(tokens.access_token, deviceId, runId, "Riley-Chen");
    assert.equal(first.statusCode, 200, first.body);
    const enriched = first.json() as RunBody & { run: RunCounters };
    assert.equal(enriched.run.enriched, 1);
    const afterFirst = await changelogBatches(userId);
    assert.ok(afterFirst > batchesBefore);

    const replay = await postEnrichment(tokens.access_token, deviceId, runId, "riley-chen");
    assert.equal(replay.statusCode, 200, replay.body);
    assert.equal((replay.json() as RunBody & { run: RunCounters }).run.enriched, 1);
    assert.equal(await changelogBatches(userId), afterFirst);
    assert.equal(await prisma.bridgeRunItem.count({ where: { kind: "enrichment", runId } }), 1);
    await assertCountersMatchItems(runId);
  });

  it("matches a mixed-case incoming handle to the canonical stored handle", async () => {
    const { tokens, userId } = await signIn("Ada Lovelace");
    const person = await prisma.people.create({
      data: { firstName: "Ada", lastName: "Lovelace", userId },
    });
    await prisma.peopleSocial.create({
      data: {
        handle: "jane-doe",
        personId: person.id,
        platform: "linkedin",
        userId,
      },
    });

    const peopleBefore = await prisma.people.count({ where: { userId } });
    const deviceId = await register(tokens.access_token, "Studio Mac");
    const runId = await lease(tokens.access_token, deviceId);
    const imported = await postConnections(tokens.access_token, deviceId, runId, [
      { firstName: "Jane", handle: "Jane-Doe", lastName: "Doe" },
    ]);
    assert.equal(imported.statusCode, 200, imported.body);
    assert.equal(await prisma.people.count({ where: { userId } }), peopleBefore);
    const social = await prisma.peopleSocial.findFirst({
      where: { personId: person.id, platform: "linkedin", userId },
    });
    assert.equal(social?.handle, "jane-doe");
    assert.equal(
      await prisma.peopleSocial.count({
        where: { handle: "jane-doe", platform: "linkedin", userId },
      }),
      1,
    );
  });

  it("rejects a connection past the 200 item cap and accepts a replay", async () => {
    const { tokens } = await signIn("Riley Chen");
    const deviceId = await register(tokens.access_token, "Studio Mac");
    const runId = await lease(tokens.access_token, deviceId);
    await prisma.bridgeRunItem.createMany({
      data: Array.from({ length: 200 }, (_, index) => ({
        handle: `conn-${index}`,
        kind: "connection",
        outcome: "created",
        runId,
      })),
    });

    const overflow = await postConnections(tokens.access_token, deviceId, runId, [
      { firstName: "Casey", handle: "conn-extra", lastName: "Quinn" },
    ]);
    assert.equal(overflow.statusCode, 422, overflow.body);
    assert.equal(errorBody(overflow).error.code, "bridge_run_limit_reached");
    assert.equal(await prisma.bridgeRunItem.count({ where: { runId } }), 200);

    const replay = await postConnections(tokens.access_token, deviceId, runId, [
      { firstName: "Casey", handle: "conn-0", lastName: "Quinn" },
    ]);
    assert.equal(replay.statusCode, 200, replay.body);
    assert.equal(await prisma.bridgeRunItem.count({ where: { runId } }), 200);
  });

  it("rejects an enrichment past the 25 item cap", async () => {
    const { tokens } = await signIn("Casey Quinn");
    const deviceId = await register(tokens.access_token, "Studio Mac");
    const runId = await lease(tokens.access_token, deviceId);
    await prisma.bridgeRunItem.createMany({
      data: Array.from({ length: 25 }, (_, index) => ({
        handle: `enrich-${index}`,
        kind: "enrichment",
        outcome: "enriched",
        runId,
      })),
    });

    const overflow = await postEnrichment(tokens.access_token, deviceId, runId, "enrich-extra");
    assert.equal(overflow.statusCode, 422, overflow.body);
    assert.equal(errorBody(overflow).error.code, "bridge_run_limit_reached");

    const replay = await postEnrichment(tokens.access_token, deviceId, runId, "enrich-0");
    assert.equal(replay.statusCode, 200, replay.body);
    assert.equal(await prisma.bridgeRunItem.count({ where: { kind: "enrichment", runId } }), 25);
  });

  it("rejects an enrichment past 70 for the user in 24 hours", async () => {
    const { tokens, userId } = await signIn("Jordan Blake");
    const deviceId = await register(tokens.access_token, "Studio Mac");
    const runId = await lease(tokens.access_token, deviceId);
    const priorRunId = generateId();
    await prisma.bridgeRun.create({
      data: {
        connector: "linkedin",
        deviceId,
        finishedAt: new Date(),
        id: priorRunId,
        startedAt: new Date(),
        status: "ok",
        trigger: "manual",
        userId,
      },
    });
    await prisma.bridgeRunItem.createMany({
      data: Array.from({ length: 70 }, (_, index) => ({
        handle: `day-${index}`,
        kind: "enrichment",
        outcome: "enriched",
        runId: priorRunId,
      })),
    });

    const overflow = await postEnrichment(tokens.access_token, deviceId, runId, "riley-chen");
    assert.equal(overflow.statusCode, 422, overflow.body);
    assert.equal(errorBody(overflow).error.code, "bridge_run_limit_reached");
    assert.equal(await prisma.bridgeRunItem.count({ where: { kind: "enrichment", runId } }), 0);
  });

  it("rejects writes after the run is closed", async () => {
    const { tokens } = await signIn("Riley Chen");
    const deviceId = await register(tokens.access_token, "Studio Mac");
    const runId = await lease(tokens.access_token, deviceId);
    const finished = await requireApp().inject({
      headers: bridgeHeaders(tokens.access_token, deviceId),
      method: "PATCH",
      payload: { errorCode: null, status: "ok" },
      url: `/bridge/runs/${runId}`,
    });
    assert.equal(finished.statusCode, 200, finished.body);

    const connections = await postConnections(tokens.access_token, deviceId, runId, [
      { firstName: "Casey", handle: "casey-quinn", lastName: "Quinn" },
    ]);
    assert.equal(connections.statusCode, 409, connections.body);
    assert.equal(errorBody(connections).error.code, "bridge_run_not_running");

    const empty = await postConnections(tokens.access_token, deviceId, runId, []);
    assert.equal(empty.statusCode, 409, empty.body);
    assert.equal(errorBody(empty).error.code, "bridge_run_not_running");

    const enrich = await postEnrichment(tokens.access_token, deviceId, runId, "casey-quinn");
    assert.equal(enrich.statusCode, 409, enrich.body);
    assert.equal(errorBody(enrich).error.code, "bridge_run_not_running");
    assert.equal(await prisma.bridgeRunItem.count({ where: { runId } }), 0);
  });

  it("captures bridge:sync_run_complete once when the run finishes", async () => {
    const { tokens, userId } = await signIn("Casey Quinn");
    const deviceId = await register(tokens.access_token, "Studio Mac");
    const runId = await lease(tokens.access_token, deviceId);
    const imported = await postConnections(tokens.access_token, deviceId, runId, [
      { firstName: "Casey", handle: "casey-quinn", lastName: "Quinn" },
    ]);
    assert.equal(imported.statusCode, 200, imported.body);

    enableProductEventCaptureForTests();
    try {
      const finished = await requireApp().inject({
        headers: bridgeHeaders(tokens.access_token, deviceId),
        method: "PATCH",
        payload: { errorCode: null, status: "ok" },
        url: `/bridge/runs/${runId}`,
      });
      assert.equal(finished.statusCode, 200, finished.body);
      const events = productEventsCapturedForTests(userId).filter(
        (event) => event.event === "bridge:sync_run_complete",
      );
      assert.equal(events.length, 1);
      const properties = events[0]?.properties ?? {};
      assert.equal(properties.connector, "linkedin");
      assert.equal(properties.run_status, "ok");
      assert.equal(properties.discovered_count, 1);
      assert.equal(properties.imported_count, 1);
      assert.equal(properties.enriched_count, 0);
      assert.equal(properties.failed_count, 0);
      assert.equal(properties.app_version, "0.1.0");
      assert.equal(typeof properties.run_duration_ms, "number");
      assert.equal(Object.hasOwn(properties, "handle"), false);
      assert.equal(Object.hasOwn(properties, "accountRef"), false);

      const second = await requireApp().inject({
        headers: bridgeHeaders(tokens.access_token, deviceId),
        method: "PATCH",
        payload: { errorCode: null, status: "ok" },
        url: `/bridge/runs/${runId}`,
      });
      assert.equal(second.statusCode, 409, second.body);
      assert.equal(
        productEventsCapturedForTests(userId).filter(
          (event) => event.event === "bridge:sync_run_complete",
        ).length,
        1,
      );
    } finally {
      disableProductEventCaptureForTests();
    }
  });
});
