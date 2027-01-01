/**
 * `POST /sync/push`: the receipt of a change commits with the change, and only a fault of the
 * client is `rejected`. A phone drops a rejected change, and sends again after a 5xx.
 *
 * Needs a migrated Postgres. It mounts the push route on a bare Fastify instance with a fixed
 * session user. Database triggers stand in for a failing server.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import {
  SQLITE_SCHEMA_HEADER,
  SQLITE_SCHEMA_VERSION,
  SYNC_PROTOCOL_HEADER,
  SYNC_PROTOCOL_VERSION,
  type SyncPushResult,
} from "@bondery/schemas/sync";
import Fastify, { type FastifyInstance } from "fastify";
import { serializerCompiler, validatorCompiler } from "fastify-zod-openapi";
import { upsertPeopleTagMembership } from "../domains/_shared/people-tags.js";
import { assertSyncLogMatchesBootstrap } from "./assert-sync-log-matches-bootstrap.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const PARALLEL_ROUNDS = 10;
const SERVER_FAULT_LABEL = "server-fault";

type Mutation = Record<string, unknown> & { id: string };

const userIds: string[] = [];
let app: FastifyInstance;
let sequence = 0;

function mutation(type: string, payload: unknown, entityId?: string): Mutation {
  sequence += 1;
  return {
    clientSequence: sequence,
    id: randomUUID(),
    payload,
    type,
    ...(entityId ? { entityId } : {}),
  };
}

function createGroup(label: string, id = randomUUID()) {
  return mutation("group.create", { color: "#3366cc", emoji: "*", id, label });
}

async function newUser(): Promise<string> {
  const id = randomUUID();
  await prisma.user.create({ data: { email: `push-${id}@example.test`, id } });
  userIds.push(id);
  return id;
}

async function send(userId: string, mutations: Mutation[]) {
  const response = await app.inject({
    headers: {
      [SQLITE_SCHEMA_HEADER]: String(SQLITE_SCHEMA_VERSION),
      [SYNC_PROTOCOL_HEADER]: String(SYNC_PROTOCOL_VERSION),
      "x-test-user": userId,
    },
    method: "POST",
    payload: { deviceId: randomUUID(), mutations },
    url: "/push",
  });
  return {
    results: response.statusCode === 200 ? response.json().results : [],
    statusCode: response.statusCode,
  } as { results: SyncPushResult[]; statusCode: number };
}

async function statuses(userId: string, mutations: Mutation[]) {
  const { results, statusCode } = await send(userId, mutations);
  assert.equal(statusCode, 200);
  return results.map((result) => result.status);
}

async function receiptCount(userId: string, mutationId?: string) {
  return prisma.syncMutationReceipt.count({
    where: { userId, ...(mutationId ? { clientMutationId: mutationId } : {}) },
  });
}

/** Make Postgres raise on matching rows of one user. Returns the function that removes it. */
async function addFault(table: string, event: string, condition: string) {
  const name = `push_fault_${randomUUID().replaceAll("-", "")}`;
  await prisma.$executeRawUnsafe(
    `CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected server fault'; END $$`,
  );
  await prisma.$executeRawUnsafe(
    `CREATE TRIGGER ${name} BEFORE ${event} ON ${table} FOR EACH ROW WHEN (${condition}) EXECUTE FUNCTION ${name}()`,
  );
  return async () => {
    await prisma.$executeRawUnsafe(`DROP TRIGGER ${name} ON ${table}`);
    await prisma.$executeRawUnsafe(`DROP FUNCTION ${name}()`);
  };
}

before(async () => {
  // The route pulls in the auth stack, which reads the env at import time.
  const { syncPushRoutes } = await import("../routes/sync/push.js");
  app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorateRequest("authUser", null);
  app.addHook("onRequest", async (request) => {
    const id = String(request.headers["x-test-user"]);
    request.authUser = { email: `push-${id}@example.test`, id };
  });
  await app.register(syncPushRoutes);
  await app.ready();
});

after(async () => {
  await app.close();
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("one mutation is one transaction", () => {
  it("leaves no row, log or receipt when the push fails after the change", async () => {
    const userId = await newUser();
    const create = createGroup("Friends");
    // Fires when the result is stored, which is after the change.
    const removeFault = await addFault(
      "sync_mutation_receipts",
      "INSERT OR UPDATE",
      `NEW.user_id = '${userId}' AND NEW.result::text <> '{}'`,
    );

    try {
      assert.equal((await send(userId, [create])).statusCode, 500);
      assert.equal(await prisma.group.count({ where: { userId } }), 0);
      assert.equal(await prisma.syncChangeLog.count({ where: { userId } }), 0);
      assert.equal(await receiptCount(userId), 0);
    } finally {
      await removeFault();
    }

    assert.deepEqual(await statuses(userId, [create]), ["applied"]);
  });

  it("applies a mutation once when it arrives twice at the same time", async () => {
    const userId = await newUser();

    for (let round = 0; round < PARALLEL_ROUNDS; round += 1) {
      const create = createGroup(`Round ${round}`);
      const answers = await Promise.all([send(userId, [create]), send(userId, [create])]);

      assert.deepEqual(
        answers
          .map((answer) => String(answer.results[0]?.status))
          .sort((a, b) => a.localeCompare(b)),
        ["applied", "duplicate"],
        `round ${round}`,
      );
    }
    assert.equal(await prisma.group.count({ where: { userId } }), PARALLEL_ROUNDS);
  });

  it("answers 5xx on a server fault and applies the rest when it is sent again", async () => {
    const userId = await newUser();
    const mutations = [createGroup("One"), createGroup(SERVER_FAULT_LABEL), createGroup("Three")];
    const removeFault = await addFault(
      "groups",
      "INSERT",
      `NEW.user_id = '${userId}' AND NEW.label = '${SERVER_FAULT_LABEL}'`,
    );

    try {
      assert.equal((await send(userId, mutations)).statusCode, 500);
      assert.equal(await receiptCount(userId), 1);
    } finally {
      await removeFault();
    }

    assert.deepEqual(await statuses(userId, mutations), ["duplicate", "applied", "applied"]);
  });

  it("rejects a client fault alone and stores no receipt for it", async () => {
    const userId = await newUser();
    const taken = randomUUID();
    await send(userId, [createGroup("Taken", taken)]);
    // Built in this order: the route sorts by `clientSequence`.
    const mutations = [createGroup("One"), createGroup("Again", taken), createGroup("Three")];
    const refused = mutations[1] as Mutation;

    const { results } = await send(userId, mutations);

    assert.deepEqual(
      results.map((result) => result.status),
      ["applied", "rejected", "applied"],
    );
    assert.equal(results[1]?.status === "rejected" && results[1].code, "conflict");
    assert.equal(await receiptCount(userId, refused.id), 0);
  });

  it("stores no receipt for a conflict, and refuses a reused id with another payload", async () => {
    const userId = await newUser();
    const personId = randomUUID();
    const create = mutation("contact.create", { firstName: "Ada", id: personId });
    await send(userId, [create]);

    const stale = {
      ...mutation("contact.update", { headline: "Stale" }, personId),
      baseUpdatedAt: "2000-01-01T00:00:00.000Z",
    };
    assert.deepEqual(await statuses(userId, [stale]), ["conflict"]);
    assert.equal(await receiptCount(userId, stale.id), 0);

    const changed = { ...create, payload: { firstName: "Bea", id: personId } };
    assert.deepEqual(await statuses(userId, [changed]), ["rejected"]);
  });
});

describe("faults that the payload causes are rejected, not retried", () => {
  it("answers rejected for a group id that exists", async () => {
    const userId = await newUser();
    const id = randomUUID();
    await send(userId, [createGroup("One", id)]);

    assert.deepEqual(await statuses(userId, [createGroup("Two", id)]), ["rejected"]);
  });

  it("tells a taken tag id apart from a taken tag label", async () => {
    const userId = await newUser();
    const id = randomUUID();
    await send(userId, [mutation("tag.create", { id, label: "Work" })]);

    const { results } = await send(userId, [
      mutation("tag.create", { id, label: "Home" }),
      mutation("tag.create", { label: "WORK" }),
    ]);

    assert.deepEqual(
      results.map((result) => result.status === "rejected" && result.code),
      ["conflict", "tag_label_exists"],
    );
  });

  it("rejects values that the database cannot store", async () => {
    const userId = await newUser();
    const personId = randomUUID();
    await send(userId, [mutation("contact.create", { firstName: "Ada", id: personId })]);
    const date = { note: null, notifyDaysBefore: null, type: "birthday" };
    const longLabel = Array.from({ length: 400 }, () => randomUUID()).join("");

    const faults = [
      mutation("contact.create", { firstName: "A\u0000da" }),
      mutation("contact.update", { keepFrequencyDays: 1.5 }, personId),
      mutation("contact.update", { keepFrequencyDays: 1e12 }, personId),
      mutation(
        "contact.replaceImportantDates",
        { dates: [{ ...date, date: "1990-13-01", id: randomUUID() }] },
        personId,
      ),
      mutation(
        "contact.replaceImportantDates",
        { dates: [{ ...date, date: "1990-01-01", id: "not-a-uuid" }] },
        personId,
      ),
      mutation("group.create", { color: "#000000", emoji: "*", label: "Nul\u0000" }),
      mutation("tag.create", { label: longLabel }),
    ];

    assert.deepEqual(
      await statuses(userId, faults),
      faults.map(() => "rejected"),
    );
  });
});

describe("every mutation type", () => {
  it("applies, also when it has nothing to write, and keeps the log complete", async () => {
    const userId = await newUser();
    const personId = randomUUID();
    const tagId = randomUUID();
    const groupId = randomUUID();
    const mutations = [
      mutation("contact.create", { firstName: "Ada", id: personId }),
      mutation("contact.update", { headline: "Mathematician" }, personId),
      mutation("contact.replaceImportantDates", { dates: [] }, personId),
      mutation("tag.create", { id: tagId, label: "Work" }),
      mutation("tag.update", {}, tagId),
      mutation("tag.update", { label: "Office" }, tagId),
      mutation("contact.addTag", { tagId }, personId),
      mutation("contact.removeTag", { tagId }, personId),
      mutation("contact.removeTag", { tagId }, personId),
      createGroup("Friends", groupId),
      mutation("group.update", {}, groupId),
      mutation("group.update", { label: "Family" }, groupId),
      mutation("group.addMembers", { personIds: [personId] }, groupId),
      mutation("group.addMembers", { personIds: [personId] }, groupId),
      mutation("group.removeMembers", { personIds: [personId] }, groupId),
      mutation("group.removeMembers", { personIds: [personId] }, groupId),
      mutation("group.delete", {}, groupId),
      mutation("tag.delete", {}, tagId),
      mutation("contact.delete", {}, personId),
    ];

    assert.deepEqual(
      await statuses(userId, mutations),
      mutations.map(() => "applied"),
    );
    assert.deepEqual(
      await statuses(userId, mutations),
      mutations.map(() => "duplicate"),
    );
    await assertSyncLogMatchesBootstrap(userId);

    // A receipt that the earlier code stored for a change with nothing to write.
    await prisma.syncMutationReceipt.updateMany({
      data: { serverSequence: 0n },
      where: { userId },
    });
    assert.deepEqual(
      await statuses(userId, mutations),
      mutations.map(() => "duplicate"),
    );
  });
});

describe("upsertPeopleTagMembership", () => {
  it("lets two first adds of the same tag both succeed", async () => {
    const userId = await newUser();
    const ctx = { user: { email: `push-${userId}@example.test`, id: userId } };
    const person = await prisma.people.create({ data: { firstName: "Ada", userId } });

    for (let round = 0; round < PARALLEL_ROUNDS; round += 1) {
      const tag = await prisma.tag.create({
        data: { color: "#000000", label: `Tag ${round}`, userId },
      });
      await Promise.all([
        upsertPeopleTagMembership(ctx, person.id, tag.id),
        upsertPeopleTagMembership(ctx, person.id, tag.id),
      ]);
    }
    assert.equal(await prisma.peopleTag.count({ where: { userId } }), PARALLEL_ROUNDS);
  });
});
