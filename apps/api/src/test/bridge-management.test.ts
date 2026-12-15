/**
 * Webapp Bridge computer list, rename, sign-out, and run history.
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
  resolveApiResourceIdentifiers,
  type TokenPair,
} from "./bridge-device-harness.js";

const { provisionBridgeClient, resolveResourceId } = await import(
  "../lib/bootstrap/provision-oauth-clients.js"
);
const { createNativeSession, createTestUser, deleteOAuthClientsAndUsers } = await import(
  "./auth-test-harness.js"
);

const ACCOUNT_REF = "acct-ref-do-not-leak";

interface DeviceListBody {
  devices: Array<{
    connectors: Array<{ accountLabel: string | null; connector: string }>;
    id: string;
    lastRun: { id: string; startedAt: string } | null;
    name: string;
  }>;
}

interface RunListBody {
  pagination: {
    hasMore: boolean;
    limit: number;
    offset: number;
    sort: string | null;
    totalCount: number;
  };
  runs: Array<{ id: string; startedAt: string }>;
}

describe("bridge management", () => {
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

  it("lists computers without accountRef and renames one", async () => {
    const { tokens, userId } = await signIn("Casey Quinn");
    const deviceId = await register(tokens.access_token, "Studio Mac");
    const olderRunId = generateId();
    const newerRunId = generateId();
    await prisma.bridgeDeviceConnector.create({
      data: {
        accountLabel: "Casey Quinn",
        accountRef: ACCOUNT_REF,
        connector: "linkedin",
        deviceId,
        status: "watching",
      },
    });
    await prisma.bridgeRun.createMany({
      data: [
        {
          connector: "linkedin",
          deviceId,
          id: olderRunId,
          startedAt: new Date("2026-12-14T08:00:00.000Z"),
          status: "ok",
          trigger: "schedule",
          userId,
        },
        {
          connector: "linkedin",
          deviceId,
          id: newerRunId,
          startedAt: new Date("2026-12-14T10:00:00.000Z"),
          status: "ok",
          trigger: "manual",
          userId,
        },
      ],
    });

    const listed = await requireApp().inject({
      headers: { authorization: `Bearer ${tokens.access_token}` },
      method: "GET",
      url: "/me/bridge/devices",
    });
    assert.equal(listed.statusCode, 200, listed.body);
    assert.equal(listed.body.includes(ACCOUNT_REF), false);
    assert.equal(listed.body.includes("accountRef"), false);
    const body = listed.json() as DeviceListBody;
    assert.equal(body.devices.length, 1);
    assert.equal(body.devices[0]?.name, "Studio Mac");
    assert.equal(body.devices[0]?.connectors[0]?.accountLabel, "Casey Quinn");
    assert.equal(body.devices[0]?.lastRun?.id, newerRunId);

    const renamed = await requireApp().inject({
      headers: {
        authorization: `Bearer ${tokens.access_token}`,
        "content-type": "application/json",
      },
      method: "PATCH",
      payload: { name: "Travel PC" },
      url: `/me/bridge/devices/${deviceId}`,
    });
    assert.equal(renamed.statusCode, 200, renamed.body);
    assert.equal((renamed.json() as { device: { name: string } }).device.name, "Travel PC");
  });

  it("returns 404 when the computer belongs to another user", async () => {
    const owner = await signIn("Jordan Blake");
    const other = await signIn("Riley Chen");
    const deviceId = await register(owner.tokens.access_token, "Studio Mac");

    const renamed = await requireApp().inject({
      headers: {
        authorization: `Bearer ${other.tokens.access_token}`,
        "content-type": "application/json",
      },
      method: "PATCH",
      payload: { name: "Travel PC" },
      url: `/me/bridge/devices/${deviceId}`,
    });
    assert.equal(renamed.statusCode, 404, renamed.body);
    assert.equal(errorBody(renamed).error.code, "bridge_device_not_found");

    const signedOut = await requireApp().inject({
      headers: { authorization: `Bearer ${other.tokens.access_token}` },
      method: "POST",
      url: `/me/bridge/devices/${deviceId}/sign-out`,
    });
    assert.equal(signedOut.statusCode, 404, signedOut.body);
    assert.equal(errorBody(signedOut).error.code, "bridge_device_not_found");

    const runs = await requireApp().inject({
      headers: { authorization: `Bearer ${other.tokens.access_token}` },
      method: "GET",
      url: `/me/bridge/runs?device_id=${deviceId}`,
    });
    assert.equal(runs.statusCode, 404, runs.body);
    assert.equal(errorBody(runs).error.code, "bridge_device_not_found");

    const stillNamed = await prisma.bridgeDevice.findUnique({ where: { id: deviceId } });
    assert.equal(stillNamed?.name, "Studio Mac");
    assert.equal(stillNamed?.signedOutAt, null);
  });

  it("pages runs by startedAt descending, then id ascending", async () => {
    const { tokens, userId } = await signIn("Casey Quinn");
    const deskId = await register(tokens.access_token, "Studio Mac");
    const travelId = await register(tokens.access_token, "Travel PC");
    const tieLow = generateId();
    const tieHigh = generateId();
    const newer = generateId();
    const older = generateId();
    const otherRun = generateId();
    const sameStart = new Date("2026-12-14T11:00:00.000Z");
    await prisma.bridgeRun.createMany({
      data: [
        {
          connector: "linkedin",
          deviceId: deskId,
          id: older,
          startedAt: new Date("2026-12-14T10:00:00.000Z"),
          status: "ok",
          trigger: "schedule",
          userId,
        },
        {
          connector: "linkedin",
          deviceId: deskId,
          id: tieLow,
          startedAt: sameStart,
          status: "ok",
          trigger: "manual",
          userId,
        },
        {
          connector: "linkedin",
          deviceId: deskId,
          id: tieHigh,
          startedAt: sameStart,
          status: "ok",
          trigger: "manual",
          userId,
        },
        {
          connector: "linkedin",
          deviceId: deskId,
          id: newer,
          startedAt: new Date("2026-12-14T12:00:00.000Z"),
          status: "ok",
          trigger: "manual",
          userId,
        },
        {
          connector: "linkedin",
          deviceId: travelId,
          id: otherRun,
          startedAt: new Date("2026-12-14T13:00:00.000Z"),
          status: "ok",
          trigger: "manual",
          userId,
        },
      ],
    });

    const first = await requireApp().inject({
      headers: { authorization: `Bearer ${tokens.access_token}` },
      method: "GET",
      url: `/me/bridge/runs?device_id=${deskId}&connector=linkedin&limit=2&offset=0`,
    });
    assert.equal(first.statusCode, 200, first.body);
    const firstPage = first.json() as RunListBody;
    assert.deepEqual(
      firstPage.runs.map((run) => run.id),
      [newer, tieLow],
    );
    assert.equal(firstPage.pagination.limit, 2);
    assert.equal(firstPage.pagination.offset, 0);
    assert.equal(firstPage.pagination.totalCount, 4);
    assert.equal(firstPage.pagination.hasMore, true);
    assert.equal(firstPage.pagination.sort, "startedAtDesc");

    const second = await requireApp().inject({
      headers: { authorization: `Bearer ${tokens.access_token}` },
      method: "GET",
      url: `/me/bridge/runs?device_id=${deskId}&connector=linkedin&limit=2&offset=2`,
    });
    assert.equal(second.statusCode, 200, second.body);
    const secondPage = second.json() as RunListBody;
    assert.deepEqual(
      secondPage.runs.map((run) => run.id),
      [tieHigh, older],
    );
    assert.equal(secondPage.pagination.hasMore, false);
  });

  it("returns 401 bridge_device_signed_out on the next bridge call", async () => {
    const { tokens } = await signIn("Jordan Blake");
    const deviceId = await register(tokens.access_token, "Studio Mac");
    const signedOut = await requireApp().inject({
      headers: { authorization: `Bearer ${tokens.access_token}` },
      method: "POST",
      url: `/me/bridge/devices/${deviceId}/sign-out`,
    });
    assert.equal(signedOut.statusCode, 200, signedOut.body);
    const { device } = signedOut.json() as { device: { signedOutAt: string | null } };
    assert.equal(typeof device.signedOutAt, "string");

    const next = await requireApp().inject({
      headers: bridgeHeaders(tokens.access_token, deviceId),
      method: "POST",
      payload: { connector: "linkedin", trigger: "manual" },
      url: "/bridge/runs",
    });
    assert.equal(next.statusCode, 401, next.body);
    assert.equal(errorBody(next).error.code, "bridge_device_signed_out");
  });
});
