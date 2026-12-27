/**
 * The list of people that Bridge runs added or read.
 */
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { generateId } from "@bondery/helpers/ids";
import type { BridgeSyncedPerson } from "@bondery/schemas/bridge";
import type { FastifyInstance } from "fastify";
import {
  bridgeHeaders,
  createBridgeApp,
  type DeviceBody,
  errorBody,
  issueTokens,
  resolveApiResourceIdentifiers,
} from "./bridge-device-harness.js";

const { provisionBridgeClient, resolveResourceId } = await import(
  "../lib/bootstrap/provision-oauth-clients.js"
);
const { createNativeSession, createTestUser, deleteOAuthClientsAndUsers } = await import(
  "./auth-test-harness.js"
);

const MINUTE_MS = 60 * 1000;

interface Bridge {
  accessToken: string;
  deviceId: string;
  userId: string;
}

interface Item {
  at: Date;
  handle?: string;
  kind?: "connection" | "enrichment";
  outcome: "created" | "enriched" | "existed" | "failed";
  personId: string | null;
}

interface PeoplePage {
  pagination: { hasMore: boolean; search: string | null; totalCount: number };
  people: BridgeSyncedPerson[];
}

function minutesAgo(minutes: number): Date {
  return new Date(Date.now() - minutes * MINUTE_MS);
}

async function addPerson(userId: string, firstName: string, lastName = "Quinn"): Promise<string> {
  const person = await prisma.people.create({ data: { firstName, lastName, userId } });
  return person.id;
}

/** One closed run of this computer with these ledger rows. */
async function addRun(bridge: Bridge, items: Item[], deviceId = bridge.deviceId): Promise<void> {
  const run = await prisma.bridgeRun.create({
    data: {
      connector: "linkedin",
      deviceId,
      finishedAt: new Date(),
      id: generateId(),
      startedAt: minutesAgo(600),
      status: "ok",
      trigger: "schedule",
      userId: bridge.userId,
    },
  });
  await prisma.bridgeRunItem.createMany({
    data: items.map((item) => ({
      createdAt: item.at,
      handle: item.handle ?? generateId(),
      kind: item.kind ?? "connection",
      outcome: item.outcome,
      personId: item.personId,
      runId: run.id,
    })),
  });
}

describe("bridge synced people", () => {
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

  async function signIn(label: string): Promise<Bridge> {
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
    return { accessToken: tokens.access_token, deviceId, userId: user.id };
  }

  function get(bridge: Bridge, query: string) {
    return requireApp().inject({
      headers: bridgeHeaders(bridge.accessToken, bridge.deviceId),
      method: "GET",
      url: `/bridge/people${query}`,
    });
  }

  async function list(bridge: Bridge, query = ""): Promise<PeoplePage> {
    const response = await get(bridge, query);
    assert.equal(response.statusCode, 200, response.body);
    return response.json() as PeoplePage;
  }

  function names(page: PeoplePage): string[] {
    return page.people.map((person) => person.firstName);
  }

  it("is empty before the first run", async () => {
    const bridge = await signIn("People Empty");
    const page = await list(bridge);
    assert.deepEqual(page.people, []);
    assert.equal(page.pagination.totalCount, 0);
  });

  it("joins the records of one person and keeps the newest time", async () => {
    const bridge = await signIn("People Joined");
    const added = await addPerson(bridge.userId, "Added");
    const known = await addPerson(bridge.userId, "Known");
    const retried = await addPerson(bridge.userId, "Retried");
    const latest = minutesAgo(5);
    await addRun(bridge, [
      { at: minutesAgo(50), outcome: "created", personId: added },
      { at: minutesAgo(40), outcome: "existed", personId: known },
      { at: minutesAgo(60), kind: "enrichment", outcome: "failed", personId: retried },
    ]);
    await addRun(bridge, [
      { at: latest, kind: "enrichment", outcome: "failed", personId: added },
      { at: minutesAgo(30), kind: "enrichment", outcome: "enriched", personId: retried },
    ]);

    const page = await list(bridge);
    assert.deepEqual(
      page.people.map(({ added: isNew, firstName, profile }) => [firstName, isNew, profile]),
      [
        ["Added", true, "failed"],
        ["Retried", false, "saved"],
        ["Known", false, null],
      ],
    );
    assert.equal(page.people[0]?.syncedAt, latest.toISOString());
    assert.equal(page.pagination.totalCount, 3);
  });

  it("lists other computers of the user, and nothing of another user", async () => {
    const bridge = await signIn("People Scope");
    const other = await signIn("People Scope Other");
    const laptop = await prisma.bridgeDevice.create({
      data: {
        appVersion: "0.1.0",
        installId: generateId(),
        lastSeenAt: new Date(),
        name: "Laptop",
        platform: "windows",
        userId: bridge.userId,
      },
    });
    const mine = await addPerson(bridge.userId, "Mine");
    const theirs = await addPerson(other.userId, "Theirs");
    await addRun(bridge, [{ at: minutesAgo(1), outcome: "created", personId: mine }], laptop.id);
    await addRun(other, [{ at: minutesAgo(1), outcome: "created", personId: theirs }]);
    // A row that names a person of another user must not show that person.
    await addRun(bridge, [{ at: minutesAgo(1), outcome: "created", personId: theirs }]);

    assert.deepEqual(names(await list(bridge)), ["Mine"]);
    assert.deepEqual(names(await list(other)), ["Theirs"]);
  });

  it("follows a merge, and leaves out deleted people and failed imports", async () => {
    const bridge = await signIn("People Merge");
    const kept = await addPerson(bridge.userId, "Kept");
    await prisma.peopleSocial.create({
      data: {
        handle: "merged-handle",
        personId: kept,
        platform: "linkedin",
        userId: bridge.userId,
      },
    });
    const unwritten = await addPerson(bridge.userId, "Unwritten");
    await addRun(bridge, [
      { at: minutesAgo(3), handle: "merged-handle", outcome: "created", personId: generateId() },
      { at: minutesAgo(2), handle: "deleted-handle", outcome: "created", personId: generateId() },
      { at: minutesAgo(1), outcome: "failed", personId: unwritten },
    ]);

    const page = await list(bridge);
    assert.deepEqual(names(page), ["Kept"]);
    assert.equal(page.pagination.totalCount, 1);
  });

  it("pages in a stable order and searches by name", async () => {
    const bridge = await signIn("People Pages");
    const at = minutesAgo(10);
    const items: Item[] = [];
    for (const name of ["Odalys", "Bertram", "Quillon"]) {
      items.push({ at, outcome: "created", personId: await addPerson(bridge.userId, name, "") });
    }
    await addPerson(bridge.userId, "Odalysa", "");
    await addRun(bridge, items);

    const first = await list(bridge, "?limit=2");
    const second = await list(bridge, "?limit=2&offset=2");
    assert.equal(first.pagination.hasMore, true);
    assert.equal(second.pagination.hasMore, false);
    assert.deepEqual(new Set([...names(first), ...names(second)]).size, 3);
    const past = await list(bridge, "?offset=50");
    assert.deepEqual(past.people, []);
    assert.equal(past.pagination.totalCount, 3);

    const found = await list(bridge, "?search=odalys");
    assert.deepEqual(names(found), ["Odalys"]);
    assert.equal(found.pagination.totalCount, 1);
    assert.equal(found.pagination.search, "odalys");
  });

  it("needs the computer header", async () => {
    const bridge = await signIn("People Header");
    const response = await requireApp().inject({
      headers: bridgeHeaders(bridge.accessToken),
      method: "GET",
      url: "/bridge/people",
    });
    assert.equal(response.statusCode, 401, response.body);
    assert.equal(errorBody(response).error.code, "bridge_device_required");
  });
});
