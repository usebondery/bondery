/**
 * What removing the last CardDAV device leaves behind: nothing but the persons and their vCard
 * extras. Removing one of several devices leaves the synced cards alone.
 *
 * Needs a migrated Postgres. Better Auth creates real keys. Redis is replaced by an in-memory
 * stand-in for the DAV key cache.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const SERVER_URL = "https://carddav.test/dav/";

type Helpers = typeof import("./dav-test-helpers.js");

describe("removing the last CardDAV device", () => {
  let helpers: Helpers;
  let services: typeof import("../services/carddav/devices.js");
  const userIds: string[] = [];

  before(async () => {
    process.env["BONDERY_INFRA_CARDDAV_ENABLED"] = "true";
    helpers = await import("./dav-test-helpers.js");
    services = await import("../services/carddav/devices.js");
    const { setDavAuthRedisForTests } = await import("../lib/platform/auth/dav-auth.js");
    const fakeRedis = helpers.createFakeRedis();
    setDavAuthRedisForTests(() => fakeRedis);
  });

  after(async () => {
    const { setDavAuthRedisForTests } = await import("../lib/platform/auth/dav-auth.js");
    setDavAuthRedisForTests();
    delete process.env["BONDERY_INFRA_CARDDAV_ENABLED"];
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  });

  async function newUser() {
    const user = await helpers.createTestUser("carddav-last");
    userIds.push(user.id);
    const { provisionNewUser } = await import("../lib/auth/provision-new-user.js");
    await provisionNewUser({ name: "CardDAV Test", userId: user.id });
    return user;
  }

  type TestUser = Awaited<ReturnType<typeof newUser>>;

  function context(user: TestUser) {
    return { user: { email: user.email, id: user.id } };
  }

  async function connect(user: TestUser, name: string) {
    return services.createCarddavDevice(context(user), { name }, SERVER_URL);
  }

  /** One card with a version, an address book with non-zero counters, and a vCard extra. */
  async function seedSyncedBook(user: TestUser) {
    const book = await prisma.carddavAddressBook.findUniqueOrThrow({ where: { userId: user.id } });
    const person = await prisma.people.create({ data: { firstName: "Ada", userId: user.id } });
    await prisma.peopleVcardExtras.create({
      data: { personId: person.id, properties: { "X-TEST": "1" }, userId: user.id },
    });
    const card = await prisma.carddavCard.create({
      data: {
        addressBookId: book.id,
        etag: "etag-1",
        href: `${person.id}.vcf`,
        kind: "person",
        personId: person.id,
        projection: {},
        revision: 7n,
        uid: person.id,
        userId: user.id,
      },
    });
    await prisma.carddavCardVersion.create({
      data: { cardId: card.id, etag: "etag-0", projection: {} },
    });
    await prisma.carddavAddressBook.update({
      data: {
        projectionVersion: 4,
        rebuildAfterPersonId: person.id,
        rebuildHead: 90n,
        reconciledThrough: 40n,
        revision: 7n,
        tombstoneFloor: 3n,
      },
      where: { id: book.id },
    });
    return { book, card, person };
  }

  it("keeps the cards while a device is left, then clears cards and versions and resets the address book", async () => {
    const user = await newUser();
    const one = await connect(user, "One");
    const two = await connect(user, "Two");
    const restKey = await helpers.createRestKey(user.id);
    const { book, card, person } = await seedSyncedBook(user);

    await services.deleteCarddavDevice(context(user), one.device.id);

    assert.equal(await prisma.carddavCard.count({ where: { userId: user.id } }), 1);
    assert.equal(await prisma.carddavCardVersion.count({ where: { cardId: card.id } }), 1);
    const untouched = await prisma.carddavAddressBook.findUniqueOrThrow({
      where: { userId: user.id },
    });
    assert.equal(untouched.generation, book.generation);
    assert.equal(untouched.revision, 7n);

    await services.deleteCarddavDevice(context(user), two.device.id);

    assert.equal(await prisma.carddavDevice.count({ where: { userId: user.id } }), 0);
    assert.equal(
      await prisma.apikey.count({ where: { configId: "carddav", referenceId: user.id } }),
      0,
    );
    assert.equal(await prisma.carddavCard.count({ where: { userId: user.id } }), 0);
    assert.equal(await prisma.carddavCardVersion.count({ where: { cardId: card.id } }), 0);

    const reset = await prisma.carddavAddressBook.findUniqueOrThrow({ where: { userId: user.id } });
    assert.equal(reset.id, book.id);
    assert.notEqual(reset.generation, book.generation);
    assert.equal(reset.revision, 0n);
    assert.equal(reset.reconciledThrough, 0n);
    assert.equal(reset.tombstoneFloor, 0n);
    assert.equal(reset.projectionVersion, 0);
    assert.equal(reset.rebuildHead, null);
    assert.equal(reset.rebuildAfterPersonId, null);

    assert.equal(await prisma.people.count({ where: { id: person.id } }), 1);
    assert.equal(await prisma.peopleVcardExtras.count({ where: { personId: person.id } }), 1);
    assert.equal(await prisma.apikey.count({ where: { id: restKey.keyId } }), 1);
  });

  it("starts a new connection from a fresh book after the last device was removed", async () => {
    const user = await newUser();
    const first = await connect(user, "Before");
    const { book } = await seedSyncedBook(user);
    await services.deleteCarddavDevice(context(user), first.device.id);

    await connect(user, "After");

    const next = await prisma.carddavAddressBook.findUniqueOrThrow({ where: { userId: user.id } });
    assert.equal(next.id, book.id);
    assert.notEqual(next.generation, book.generation);
    assert.equal(next.revision, 0n);
    assert.equal(await prisma.carddavCard.count({ where: { userId: user.id } }), 0);
  });

  it("a queued first build does nothing once the last device is gone", async () => {
    const user = await newUser();
    const created = await connect(user, "Phone");
    await prisma.people.create({ data: { firstName: "Grace", userId: user.id } });
    await services.deleteCarddavDevice(context(user), created.device.id);

    const { runCarddavFirstBuild } = await import("../lib/carddav/first-build.js");
    await runCarddavFirstBuild(user.id, { info: () => undefined } as never);

    assert.equal(await prisma.carddavCard.count({ where: { userId: user.id } }), 0);
    const book = await prisma.carddavAddressBook.findUniqueOrThrow({ where: { userId: user.id } });
    assert.equal(book.revision, 0n);
    assert.equal(book.projectionVersion, 0);
  });
});
