/**
 * Shared setup for the CardDAV route tests. Needs a migrated Postgres. Better Auth creates real
 * device keys. Redis is replaced by a fake and storage by memory, so no other service is required.
 */
import assert from "node:assert/strict";
import { after, before } from "node:test";
import { prisma } from "@bondery/db";
import type { FastifyInstance } from "fastify";
import { createContact } from "../domains/contacts/create-contact.js";
import { getCardsByHrefs } from "../lib/carddav/card-store.js";
import { reconcileAddressBook } from "../lib/carddav/reconcile.js";
import { newUser } from "../lib/carddav/reconcile-test-helpers.js";
import { DAVX5_ADDRESS_BOOK } from "../lib/dav/xml/fixtures.js";
import { resetStorageForTests, setStorageForTests } from "../lib/storage/get-storage.js";
import { readMultistatus } from "./dav-xml-assertions.js";
import { loadTestEnv } from "./load-test-env.js";
import { createMemoryStorage } from "./memory-storage.js";

loadTestEnv();

const IOS_AGENT = "iOS/17.4 (21E219) dataaccessd/1.0";
const XML = { "content-type": "application/xml" };

type Helpers = typeof import("./dav-test-helpers.js");

interface Device {
  deviceId: string;
  key: string;
  userId: string;
}

interface Call {
  headers?: Record<string, string>;
  payload?: string;
  url: string;
}

/**
 * Registers `before` and `after` hooks that start the app with the CardDAV switch on, and returns
 * the helpers a test uses. Call it inside a `describe`.
 */
function useDavHarness() {
  let app: FastifyInstance | undefined;
  let helpers: Helpers | undefined;
  const userIds: string[] = [];

  before(async () => {
    process.env["BONDERY_INFRA_CARDDAV_ENABLED"] = "true";
    helpers = await import("./dav-test-helpers.js");
    const { setDavAuthRedisForTests } = await import("../lib/platform/auth/dav-auth.js");
    const redis = helpers.createFakeRedis();
    setDavAuthRedisForTests(() => redis);
    setStorageForTests(createMemoryStorage());
    const { createTestApp } = await import("./create-test-app.js");
    app = await createTestApp();
  });

  after(async () => {
    const { setDavAuthRedisForTests } = await import("../lib/platform/auth/dav-auth.js");
    setDavAuthRedisForTests();
    resetStorageForTests();
    delete process.env["BONDERY_INFRA_CARDDAV_ENABLED"];
    await app?.close();
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  });

  function requireApp(): FastifyInstance {
    assert.ok(app, "the app starts in before()");
    return app;
  }

  function requireHelpers(): Helpers {
    assert.ok(helpers, "the helpers load in before()");
    return helpers;
  }

  /** A user with one contact per name, one device, and a reconciled address book. */
  async function setup(names: string[]) {
    const { ctx, id } = await newUser();
    userIds.push(id);
    const personIds: string[] = [];
    for (const firstName of names) {
      const created = await createContact(ctx, { firstName, lastName: "Test" });
      personIds.push(created.data.personId);
    }
    await reconcileAddressBook(id);
    const created = await requireHelpers().createDavDevice(id);
    const device: Device = { deviceId: created.deviceId, key: created.key, userId: id };
    return { ctx, device, personIds };
  }

  function send(device: Device, method: string, call: Call, userAgent = IOS_AGENT) {
    return requireApp().inject({
      headers: {
        authorization: requireHelpers().basicAuth(device.userId, device.key),
        "user-agent": userAgent,
        ...call.headers,
      },
      method: method as "GET",
      payload: call.payload,
      url: call.url,
    });
  }

  const bookUrl = (device: Device) => `/dav/addressbooks/${device.userId}/bondery/`;
  const cardUrl = (device: Device, personId: string) => `${bookUrl(device)}${personId}.vcf`;

  async function cardRecord(device: Device, personId: string) {
    const book = await prisma.carddavAddressBook.findUniqueOrThrow({
      where: { userId: device.userId },
    });
    const [card] = await getCardsByHrefs(book.id, [`${personId}.vcf`]);
    assert.ok(card);
    return card;
  }

  async function ctagOf(device: Device): Promise<string> {
    const response = await send(device, "PROPFIND", {
      headers: { ...XML, depth: "0" },
      payload: DAVX5_ADDRESS_BOOK,
      url: bookUrl(device),
    });
    const [book] = readMultistatus(response.body);
    return (
      book?.propstats.find((propstat) => propstat.status === 200)?.props["getctag"]?.text ?? ""
    );
  }

  return {
    get app() {
      return requireApp();
    },
    bookUrl,
    cardRecord,
    cardUrl,
    ctagOf,
    send,
    setup,
  };
}

export type { Device };
export { useDavHarness, XML };
