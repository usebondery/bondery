/**
 * Bridge device registration, heartbeat, uninstall, and the run lease.
 */
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { BRIDGE_OAUTH_CLIENT_ID } from "@bondery/helpers/env/oauth-client-ids";
import { generateId } from "@bondery/helpers/ids";
import type { FastifyInstance } from "fastify";
import { revokeOAuthGrant } from "../lib/bridge/grant.js";
import {
  bridgeHeaders,
  createBridgeApp,
  type DeviceBody,
  errorBody,
  HOUR_MS,
  issueTokens,
  RESOURCE,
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

describe("bridge devices and runs", () => {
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

  async function signIn(
    label: string,
  ): Promise<{ sessionToken: string; tokens: TokenPair; userId: string }> {
    assert.ok(app);
    if (!app) {
      throw new Error("test app was not created");
    }
    const user = await createTestUser(label);
    createdUserIds.push(user.id);
    const sessionToken = await createNativeSession(user.id);
    const tokens = await issueTokens(app, sessionToken, randomInt(1024, 65_535));
    return { sessionToken, tokens, userId: user.id };
  }

  async function register(
    accessToken: string,
    input: { installId?: string; name: string },
  ): Promise<{ body: DeviceBody; statusCode: number }> {
    assert.ok(app);
    if (!app) {
      throw new Error("test app was not created");
    }
    const response = await app.inject({
      headers: bridgeHeaders(accessToken),
      method: "POST",
      payload: {
        appVersion: "0.1.0",
        installId: input.installId ?? generateId(),
        name: input.name,
        platform: "macos",
      },
      url: "/bridge/devices",
    });
    return { body: response.json() as DeviceBody, statusCode: response.statusCode };
  }

  it("registers one install id once and updates the same computer", async () => {
    assert.ok(app);
    if (!app) {
      throw new Error("test app was not created");
    }
    const { tokens } = await signIn("Bridge Register");
    const installId = generateId();
    const first = await register(tokens.access_token, { installId, name: "Desk Mac" });
    assert.equal(first.statusCode, 201, JSON.stringify(first.body));
    const second = await register(tokens.access_token, { installId, name: "Desk Mini" });
    assert.equal(second.statusCode, 200, JSON.stringify(second.body));
    assert.equal(second.body.device.id, first.body.device.id);
    assert.equal(second.body.device.installId, installId);
    assert.equal(second.body.device.name, "Desk Mini");
    assert.equal(second.body.device.signedOutAt, null);
    const rows = await prisma.bridgeDevice.count({ where: { installId } });
    assert.equal(rows, 1);
  });

  it("clears sign-out when a new token family registers the same install", async () => {
    assert.ok(app);
    if (!app) {
      throw new Error("test app was not created");
    }
    const { sessionToken, tokens } = await signIn("Bridge Resign");
    const installId = generateId();
    const first = await register(tokens.access_token, { installId, name: "Desk Mac" });
    assert.equal(first.statusCode, 201, JSON.stringify(first.body));
    const deviceId = first.body.device.id;
    await prisma.bridgeDevice.update({
      data: { signedOutAt: new Date() },
      where: { id: deviceId },
    });
    const signedOut = await app.inject({
      headers: bridgeHeaders(tokens.access_token, deviceId),
      method: "PATCH",
      payload: { appVersion: "0.1.0", connectors: [] },
      url: "/bridge/devices/current",
    });
    assert.equal(signedOut.statusCode, 401, signedOut.body);
    assert.equal(errorBody(signedOut).error.code, "bridge_device_signed_out");

    const grant = await prisma.bridgeDevice.findUnique({
      select: { oauthGrantId: true },
      where: { id: deviceId },
    });
    assert.ok(grant?.oauthGrantId);
    if (!grant?.oauthGrantId) {
      throw new Error("device has no grant");
    }
    await revokeOAuthGrant(grant.oauthGrantId);
    const next = await issueTokens(app, sessionToken, randomInt(1024, 65_535));
    const again = await register(next.access_token, { installId, name: "Desk Mac" });
    assert.equal(again.statusCode, 200, JSON.stringify(again.body));
    assert.equal(again.body.device.id, deviceId);
    assert.equal(again.body.device.signedOutAt, null);
    const row = await prisma.bridgeDevice.findUnique({
      select: { oauthGrantId: true, signedOutAt: true },
      where: { id: deviceId },
    });
    assert.equal(row?.signedOutAt, null);
    assert.notEqual(row?.oauthGrantId, grant.oauthGrantId);

    const heartbeat = await app.inject({
      headers: bridgeHeaders(next.access_token, deviceId),
      method: "PATCH",
      payload: { appVersion: "0.1.0", connectors: [] },
      url: "/bridge/devices/current",
    });
    assert.equal(heartbeat.statusCode, 200, heartbeat.body);
  });

  it("stores connector state and returns the LinkedIn window", async () => {
    assert.ok(app);
    if (!app) {
      throw new Error("test app was not created");
    }
    const { tokens } = await signIn("Bridge Heartbeat");
    const created = await register(tokens.access_token, { name: "Desk Mac" });
    assert.equal(created.statusCode, 201, JSON.stringify(created.body));
    const response = await app.inject({
      headers: bridgeHeaders(tokens.access_token, created.body.device.id),
      method: "PATCH",
      payload: {
        appVersion: "0.1.1",
        connectors: [
          {
            accountLabel: "Casey Quinn",
            accountRef: "casey-quinn",
            connector: "linkedin",
            status: "watching",
          },
        ],
      },
      url: "/bridge/devices/current",
    });
    assert.equal(response.statusCode, 200, response.body);
    assert.equal(response.body.includes("accountRef"), false);
    assert.equal(response.body.includes("casey-quinn"), false);
    const body = response.json() as {
      connectors: {
        linkedin: {
          lastRunDeviceName: string | null;
          lastRunStartedAt: string | null;
          nextAllowedAt: string;
        };
      };
      device: { appVersion: string; id: string };
    };
    assert.equal(body.device.id, created.body.device.id);
    assert.equal(body.device.appVersion, "0.1.1");
    assert.equal(body.connectors.linkedin.lastRunDeviceName, null);
    assert.equal(body.connectors.linkedin.lastRunStartedAt, null);
    assert.ok(Date.parse(body.connectors.linkedin.nextAllowedAt) <= Date.now() + 5000);
    const connector = await prisma.bridgeDeviceConnector.findUnique({
      where: {
        deviceId_connector: { connector: "linkedin", deviceId: created.body.device.id },
      },
    });
    assert.equal(connector?.status, "watching");
    assert.equal(connector?.accountRef, "casey-quinn");
    assert.equal(connector?.accountLabel, "Casey Quinn");
  });

  it("revokes the token family when the computer is removed", async () => {
    assert.ok(app);
    if (!app) {
      throw new Error("test app was not created");
    }
    const { tokens } = await signIn("Bridge Uninstall");
    const created = await register(tokens.access_token, { name: "Desk Mac" });
    assert.equal(created.statusCode, 201, JSON.stringify(created.body));
    const removed = await app.inject({
      headers: bridgeHeaders(tokens.access_token, created.body.device.id),
      method: "DELETE",
      url: "/bridge/devices/current",
    });
    assert.equal(removed.statusCode, 204, removed.body);
    const row = await prisma.bridgeDevice.findUnique({ where: { id: created.body.device.id } });
    assert.equal(row, null);
    const refresh = await app.inject({
      headers: { "content-type": "application/x-www-form-urlencoded" },
      method: "POST",
      payload: new URLSearchParams({
        client_id: BRIDGE_OAUTH_CLIENT_ID,
        grant_type: "refresh_token",
        refresh_token: tokens.refresh_token,
        resource: RESOURCE,
      }).toString(),
      url: "/auth/oauth2/token",
    });
    assert.equal(
      (refresh.json() as { error?: string }).error,
      "invalid_grant",
      `refresh after uninstall: ${refresh.statusCode} ${refresh.body}`,
    );
  });

  it("signs out only the computer that asks and keeps its row", async () => {
    assert.ok(app);
    if (!app) {
      throw new Error("test app was not created");
    }
    const server = app;
    const owner = await signIn("Bridge Sign Out");
    const other = await signIn("Bridge Sign Out Other");
    // Each computer signs in from its own browser, so each has its own session.
    const secondSession = await createNativeSession(owner.userId);
    const secondTokens = await issueTokens(server, secondSession, randomInt(1024, 65_535));
    const desk = await register(owner.tokens.access_token, { name: "Desk Mac" });
    const travel = await register(secondTokens.access_token, { name: "Travel PC" });
    const foreign = await register(other.tokens.access_token, { name: "Other Mac" });
    const signOut = () =>
      server.inject({
        headers: bridgeHeaders(owner.tokens.access_token, desk.body.device.id),
        method: "POST",
        payload: {},
        url: "/bridge/devices/current/sign-out",
      });
    const refresh = (tokens: TokenPair) =>
      server.inject({
        headers: { "content-type": "application/x-www-form-urlencoded" },
        method: "POST",
        payload: new URLSearchParams({
          client_id: BRIDGE_OAUTH_CLIENT_ID,
          grant_type: "refresh_token",
          refresh_token: tokens.refresh_token,
          resource: RESOURCE,
        }).toString(),
        url: "/auth/oauth2/token",
      });
    const signedOutAt = async (id: string) =>
      (await prisma.bridgeDevice.findUniqueOrThrow({ where: { id } })).signedOutAt;

    const crossTenant = await server.inject({
      headers: bridgeHeaders(owner.tokens.access_token, foreign.body.device.id),
      method: "POST",
      payload: {},
      url: "/bridge/devices/current/sign-out",
    });
    assert.equal(crossTenant.statusCode, 401, crossTenant.body);

    const first = await signOut();
    assert.equal(first.statusCode, 204, first.body);
    assert.equal(first.body, "");
    const at = await signedOutAt(desk.body.device.id);
    assert.ok(at);

    const second = await signOut();
    assert.equal(second.statusCode, 401, second.body);
    assert.equal(errorBody(second).error.code, "bridge_device_signed_out");
    assert.deepEqual(await signedOutAt(desk.body.device.id), at);

    const revoked = await refresh(owner.tokens);
    assert.equal((revoked.json() as { error?: string }).error, "invalid_grant");
    assert.equal(await signedOutAt(travel.body.device.id), null);
    assert.equal(await signedOutAt(foreign.body.device.id), null);
    assert.equal((await refresh(secondTokens)).statusCode, 200);
    assert.equal((await refresh(other.tokens)).statusCode, 200);
  });

  it("lets one of ten parallel acquires win", async () => {
    assert.ok(app);
    if (!app) {
      throw new Error("test app was not created");
    }
    const { tokens, userId } = await signIn("Bridge Lease");
    const created = await register(tokens.access_token, { name: "Desk Mac" });
    assert.equal(created.statusCode, 201, JSON.stringify(created.body));
    const server = app;
    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        server.inject({
          headers: bridgeHeaders(tokens.access_token, created.body.device.id),
          method: "POST",
          payload: { connector: "linkedin", trigger: "manual" },
          url: "/bridge/runs",
        }),
      ),
    );
    const createdRuns = responses.filter((response) => response.statusCode === 201);
    const conflicts = responses.filter((response) => response.statusCode === 409);
    assert.equal(
      createdRuns.length,
      1,
      responses.map((response) => `${response.statusCode} ${response.body}`).join("\n"),
    );
    assert.equal(conflicts.length, 9);
    for (const conflict of conflicts) {
      const body = errorBody(conflict);
      assert.equal(body.error.code, "bridge_run_too_soon");
      assert.equal(body.error.details?.lastRunDeviceName, "Desk Mac");
      assert.equal(typeof body.error.details?.lastRunStartedAt, "string");
      assert.equal(typeof body.error.details?.nextAllowedAt, "string");
    }
    const running = await prisma.bridgeRun.count({
      where: { status: "running", userId },
    });
    assert.equal(running, 1);
  });

  it("closes a running row older than 6 hours before the next acquire", async () => {
    assert.ok(app);
    if (!app) {
      throw new Error("test app was not created");
    }
    const { tokens, userId } = await signIn("Bridge Reaper");
    const created = await register(tokens.access_token, { name: "Desk Mac" });
    assert.equal(created.statusCode, 201, JSON.stringify(created.body));
    const staleId = generateId();
    await prisma.bridgeRun.create({
      data: {
        connector: "linkedin",
        deviceId: created.body.device.id,
        id: staleId,
        startedAt: new Date(Date.now() - 7 * HOUR_MS),
        status: "running",
        trigger: "schedule",
        userId,
      },
    });
    const response = await app.inject({
      headers: bridgeHeaders(tokens.access_token, created.body.device.id),
      method: "POST",
      payload: { connector: "linkedin", trigger: "schedule" },
      url: "/bridge/runs",
    });
    assert.equal(response.statusCode, 201, response.body);
    const stale = await prisma.bridgeRun.findUnique({ where: { id: staleId } });
    assert.equal(stale?.status, "abandoned");
    assert.ok(stale?.finishedAt);
    const leased = response.json() as RunBody;
    assert.notEqual(leased.run.id, staleId);
    assert.equal(leased.run.status, "running");
  });

  it("applies the 20 hour window across two computers", async () => {
    assert.ok(app);
    if (!app) {
      throw new Error("test app was not created");
    }
    const { tokens } = await signIn("Bridge Window");
    const desk = await register(tokens.access_token, { name: "Desk Mac" });
    const travel = await register(tokens.access_token, { name: "Travel PC" });
    assert.equal(desk.statusCode, 201, JSON.stringify(desk.body));
    assert.equal(travel.statusCode, 201, JSON.stringify(travel.body));

    const leased = await app.inject({
      headers: bridgeHeaders(tokens.access_token, desk.body.device.id),
      method: "POST",
      payload: { connector: "linkedin", trigger: "schedule" },
      url: "/bridge/runs",
    });
    assert.equal(leased.statusCode, 201, leased.body);
    const runId = (leased.json() as RunBody).run.id;

    const rejectedCounts = await app.inject({
      headers: bridgeHeaders(tokens.access_token, desk.body.device.id),
      method: "PATCH",
      payload: { discovered: 4, errorCode: null, status: "ok" },
      url: `/bridge/runs/${runId}`,
    });
    assert.equal(rejectedCounts.statusCode, 400, rejectedCounts.body);

    const finished = await app.inject({
      headers: bridgeHeaders(tokens.access_token, desk.body.device.id),
      method: "PATCH",
      payload: { errorCode: null, status: "ok" },
      url: `/bridge/runs/${runId}`,
    });
    assert.equal(finished.statusCode, 200, finished.body);
    const closed = finished.json() as RunBody;
    assert.equal(closed.run.status, "ok");
    assert.equal(closed.run.errorCode, null);
    assert.equal(closed.run.discovered, 0);

    const tooSoon = await app.inject({
      headers: bridgeHeaders(tokens.access_token, travel.body.device.id),
      method: "POST",
      payload: { connector: "linkedin", trigger: "manual" },
      url: "/bridge/runs",
    });
    assert.equal(tooSoon.statusCode, 409, tooSoon.body);
    const {
      error: { code, details },
    } = errorBody(tooSoon);
    assert.equal(code, "bridge_run_too_soon");
    assert.equal(details?.lastRunDeviceName, "Desk Mac");
    assert.equal(typeof details?.lastRunStartedAt, "string");
    assert.equal(typeof details?.nextAllowedAt, "string");
    if (!details?.lastRunStartedAt || !details.nextAllowedAt) {
      throw new Error("too-soon details are missing");
    }
    assert.equal(
      Date.parse(details.nextAllowedAt) - Date.parse(details.lastRunStartedAt),
      20 * HOUR_MS,
    );

    await prisma.bridgeRun.update({
      data: { startedAt: new Date(Date.now() - 21 * HOUR_MS) },
      where: { id: runId },
    });
    const later = await app.inject({
      headers: bridgeHeaders(tokens.access_token, travel.body.device.id),
      method: "POST",
      payload: { connector: "linkedin", trigger: "manual" },
      url: "/bridge/runs",
    });
    assert.equal(later.statusCode, 201, later.body);
  });

  it("hides another user's run", async () => {
    assert.ok(app);
    if (!app) {
      throw new Error("test app was not created");
    }
    const owner = await signIn("Bridge Owner");
    const other = await signIn("Bridge Other");
    const ownerDevice = await register(owner.tokens.access_token, { name: "Desk Mac" });
    const otherDevice = await register(other.tokens.access_token, { name: "Travel PC" });
    assert.equal(ownerDevice.statusCode, 201, JSON.stringify(ownerDevice.body));
    assert.equal(otherDevice.statusCode, 201, JSON.stringify(otherDevice.body));
    const leased = await app.inject({
      headers: bridgeHeaders(owner.tokens.access_token, ownerDevice.body.device.id),
      method: "POST",
      payload: { connector: "linkedin", trigger: "manual" },
      url: "/bridge/runs",
    });
    assert.equal(leased.statusCode, 201, leased.body);
    const runId = (leased.json() as RunBody).run.id;
    const hidden = await app.inject({
      headers: bridgeHeaders(other.tokens.access_token, otherDevice.body.device.id),
      method: "PATCH",
      payload: { errorCode: "failed", status: "failed" },
      url: `/bridge/runs/${runId}`,
    });
    assert.equal(hidden.statusCode, 404, hidden.body);
    assert.equal(errorBody(hidden).error.code, "bridge_run_not_found");
    const stillRunning = await prisma.bridgeRun.findUnique({ where: { id: runId } });
    assert.equal(stillRunning?.status, "running");
  });
});
