import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isUuidV7 } from "@bondery/helpers/ids";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "#generated/prisma/client.js";
import { injectCreateIds, runtimeModelsFromPrismaClient } from "#inject-create-ids.js";

const models = runtimeModelsFromPrismaClient(
  new PrismaClient({
    adapter: new PrismaPg({
      connectionString: "postgresql://unused:unused@127.0.0.1:1/unused",
    }),
  }),
);

const DEVICE_ID = "01932f1a-7b2e-7000-8000-000000000010";
const PERSON_ID = "01932f1a-7b2e-7000-8000-000000000002";
const USER_ID = "01932f1a-7b2e-7000-8000-000000000003";

function inject<T>(model: string, data: T): T {
  return injectCreateIds(data, { model, models });
}

type Plain = Record<string, unknown> & { create?: unknown; id?: unknown };

function nestedCreate(value: unknown): Record<string, unknown> {
  assert.ok(isPlain(value));
  const { create } = value;
  if (!isPlain(create)) {
    throw new Error("expected a nested create object");
  }
  return create;
}

function isPlain(value: unknown): value is Plain {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readId(value: unknown): string {
  assert.ok(isPlain(value));
  const { id } = value;
  if (typeof id !== "string") {
    throw new Error("expected an id string");
  }
  return id;
}

describe("injectCreateIds", () => {
  it("injects UUIDv7 when id is missing", () => {
    const result = inject("People", { firstName: "Ada" });
    assert.equal(isUuidV7(readId(result)), true);
    assert.equal(result.firstName, "Ada");
  });

  it("preserves an explicit id", () => {
    const existingId = "01932f1a-7b2e-7000-8000-000000000001";
    const result = inject("People", { firstName: "Ada", id: existingId });
    assert.equal(result.id, existingId);
  });

  it("injects ids for nested create payloads", () => {
    const result = inject("People", {
      firstName: "Ada",
      phones: {
        create: [{ number: "+15551234567" }],
      },
    });

    const [phone] = result.phones.create;
    assert.equal(isUuidV7(readId(result)), true);
    assert.equal(isUuidV7(readId(phone)), true);
  });

  it("injects ids for nested connectOrCreate and upsert creates", () => {
    const connected = inject("People", {
      phones: {
        connectOrCreate: {
          create: { number: "+15551234567" },
          where: { id: PERSON_ID },
        },
      },
    });
    const upserted = inject("People", {
      phones: {
        upsert: {
          create: { number: "+15557654321" },
          update: { number: "+15550000000" },
          where: { id: PERSON_ID },
        },
      },
    });

    assert.equal(isUuidV7(readId(nestedCreate(connected.phones.connectOrCreate))), true);
    assert.equal(isUuidV7(readId(nestedCreate(upserted.phones.upsert))), true);
    assert.equal(upserted.phones.upsert.update.number, "+15550000000");
  });
});

describe("injectCreateIds composite keys", () => {
  it("does not inject id for composite-key rows", () => {
    const result = inject("InteractionParticipant", {
      interactionId: "01932f1a-7b2e-7000-8000-000000000001",
      personId: PERSON_ID,
    });

    assert.equal("id" in result, false);
  });

  it("does not inject id for a Bridge connector or run item", () => {
    const connector = { accountLabel: "Ada Lovelace", connector: "linkedin", status: "watching" };
    const item = { handle: "ada-lovelace", kind: "connection", outcome: "created" };

    assert.equal("id" in inject("BridgeDeviceConnector", connector), false);
    assert.equal("id" in inject("BridgeRunItem", item), false);
  });

  it("does not inject id for CardDAV card versions and vCard extras", () => {
    const version = { cardId: "01932f1a-7b2e-7000-8000-000000000003", etag: "abc", projection: {} };
    const extras = {
      personId: "01932f1a-7b2e-7000-8000-000000000002",
      properties: {},
      userId: "u",
    };

    assert.deepEqual(inject("CarddavCardVersion", version), version);
    assert.deepEqual(inject("PeopleVcardExtras", extras), extras);
  });

  it("injects a v7 id for a Bridge run that also carries connector and status", () => {
    const result = inject("BridgeRun", {
      connector: "linkedin",
      deviceId: DEVICE_ID,
      startedAt: new Date(0),
      status: "running",
      trigger: "schedule",
      userId: USER_ID,
    });

    assert.equal(isUuidV7(readId(result)), true);
  });
});

describe("injectCreateIds nested composite writes", () => {
  it("does not inject id for a nested Bridge connector or run item", () => {
    const device = inject("BridgeDevice", {
      connectors: {
        create: { connector: "linkedin", status: "watching" },
        createMany: { data: [{ connector: "linkedin", status: "paused" }] },
      },
    });
    const run = inject("BridgeRun", {
      items: {
        connectOrCreate: {
          create: { handle: "ada-lovelace", kind: "connection", outcome: "created" },
          where: {
            runId_kind_handle: {
              handle: "ada-lovelace",
              kind: "connection",
              runId: "01932f1a-7b2e-7000-8000-000000000099",
            },
          },
        },
        create: { handle: "ada-lovelace", kind: "connection", outcome: "created" },
        upsert: {
          create: { handle: "grace-hopper", kind: "connection", outcome: "created" },
          update: { outcome: "skipped" },
          where: {
            runId_kind_handle: {
              handle: "grace-hopper",
              kind: "connection",
              runId: "01932f1a-7b2e-7000-8000-000000000099",
            },
          },
        },
      },
    });

    assert.equal(isUuidV7(readId(device)), true);
    assert.equal("id" in nestedCreate(device.connectors), false);
    assert.equal("id" in (device.connectors.createMany.data[0] ?? {}), false);
    assert.equal(isUuidV7(readId(run)), true);
    assert.equal("id" in nestedCreate(run.items), false);
    assert.equal("id" in nestedCreate(run.items.connectOrCreate), false);
    assert.equal("id" in nestedCreate(run.items.upsert), false);
    assert.equal(run.items.upsert.update.outcome, "skipped");
  });
});

const compositeCreates = [
  {
    child: { connector: "linkedin", status: "watching" },
    field: "connectors",
    parent: "BridgeDevice",
  },
  {
    child: { handle: "ada-lovelace", kind: "connection", outcome: "created" },
    field: "items",
    parent: "BridgeRun",
  },
  {
    child: { personId: PERSON_ID },
    field: "participants",
    parent: "Interaction",
  },
  {
    child: {
      changeIndex: 0,
      entityId: PERSON_ID,
      operation: "insert",
      serverSequence: 1n,
      tableName: "people",
    },
    field: "syncChangeLogs",
    parent: "User",
  },
  {
    child: {
      clientMutationId: "mutation-1",
      mutationType: "create",
      payloadHash: "hash",
      result: {},
      serverSequence: 1n,
    },
    field: "syncMutationReceipts",
    parent: "User",
  },
  {
    child: {
      key: "idem-1",
      lockedUntil: new Date(0),
      requestHash: "hash",
      status: "completed",
    },
    field: "idempotencyKeys",
    parent: "User",
  },
  {
    child: { lastSequence: 1n },
    field: "syncUserSequence",
    parent: "User",
  },
] as const;

describe("injectCreateIds nested composite models", () => {
  it("does not inject id for one nested create per composite-key model", () => {
    for (const { child, field, parent } of compositeCreates) {
      const result = inject(parent, { [field]: { create: child } }) as Record<string, unknown>;
      assert.equal(isUuidV7(readId(result)), true, parent);
      assert.equal("id" in nestedCreate(result[field]), false, `${parent}.${field}`);
    }
  });

  it("does not inject id for a model whose key is not a field named id", () => {
    const pending = {
      email: "ada@example.test",
      status: "active",
      stripeSubscriptionId: "sub_123",
    };
    const sequence = { lastSequence: 1n, userId: USER_ID };

    assert.deepEqual(inject("PendingSubscription", pending), pending);
    assert.deepEqual(inject("SyncUserSequence", sequence), sequence);
  });

  it("does not inject id for a Stripe webhook event, which is keyed by eventId", () => {
    const row = { eventId: "evt_123", eventType: "invoice.paid" };

    assert.deepEqual(inject("StripeWebhookEvent", row), row);
    assert.deepEqual(inject("StripeWebhookEvent", [row]), [row]);
  });
});
