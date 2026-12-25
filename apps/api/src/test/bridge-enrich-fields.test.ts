/**
 * Write rules for a person who is already in Bondery.
 * A Bridge run fills empty fields. The user's own Enrich and CSV import replace them.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { type AddressInfo, BlockList } from "node:net";
import { after, before, beforeEach, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import sharp from "sharp";
import { enrichContact } from "../domains/contacts/enrichment/enrich.js";
import { commitLinkedInImport } from "../domains/import/linkedin.js";
import type { BridgeRunIngestContext, BridgeRunItemDraft } from "../lib/bridge/run-context.js";
import { getContactAvatarStoragePath } from "../lib/contacts/avatar-storage.js";
import { setGeocoderForTests } from "../lib/integrations/mapy.js";
import { configureMapsClient } from "../lib/integrations/mapy-client.js";
import { setOutboundTransportForTests } from "../lib/outbound/outbound-fetch.js";
import {
  AVATARS_BUCKET,
  resetStorageForTests,
  setStorageForTests,
} from "../lib/storage/get-storage.js";
import { assertSyncLogMatchesBootstrap } from "./assert-sync-log-matches-bootstrap.js";
import { loadTestEnv } from "./load-test-env.js";
import { createMemoryStorage } from "./memory-storage.js";

loadTestEnv();

const USER_PHOTO = Buffer.from("photo the user chose");

const EDITED = {
  firstName: "Bob",
  headline: "My dentist",
  lastName: "Edited",
  location: "Grandma's house",
  middleName: "Q",
  timezone: "America/New_York",
};

const EMPTY = {
  firstName: "",
  headline: null,
  lastName: null,
  location: null,
  middleName: null,
  timezone: null,
};

const FROM_LINKEDIN = {
  firstName: "Robert",
  headline: "Engineer",
  lastName: "Quinn",
  location: "Prague, Czechia",
  middleName: "James",
  timezone: "Europe/Prague",
};

const run: BridgeRunIngestContext = { handle: null, recordItems: () => Promise.resolve() };

const userIds: string[] = [];
let storage = createMemoryStorage();
let geocoderCalls = 0;
let photoServer: Server;
let photoUrl: string;
/** Runs while the photo downloads, before the server answers. */
let duringDownload: () => Promise<void> = () => Promise.resolve();

function linkedInProfile() {
  return {
    firstName: "Robert",
    headline: "Engineer",
    lastName: "Quinn",
    linkedinBio: "Builds bridges.",
    location: "Prague",
    middleName: "James",
    profileImageUrl: photoUrl,
  };
}

async function newPerson(fields: Partial<typeof EDITED> | typeof EMPTY) {
  const userId = randomUUID();
  await prisma.user.create({
    data: { email: `enrich-${userId}@example.test`, id: userId, name: "Enrich Fields" },
  });
  userIds.push(userId);
  const person = await prisma.people.create({
    data: { ...EMPTY, ...fields, userId },
  });
  return { ctx: { user: { email: `enrich-${userId}@example.test`, id: userId } }, person };
}

async function readPerson(id: string) {
  const [row] = await prisma.$queryRaw<
    Array<typeof FROM_LINKEDIN & { hasAvatar: boolean; hasPoint: boolean }>
  >`
    SELECT first_name AS "firstName", middle_name AS "middleName", last_name AS "lastName",
           headline, location, timezone, has_avatar AS "hasAvatar",
           "gisPoint" IS NOT NULL AS "hasPoint"
    FROM people WHERE id = ${id}::uuid
  `;
  assert.ok(row);
  return row;
}

async function giveUserPhoto(userId: string, personId: string): Promise<void> {
  await storage.put(AVATARS_BUCKET, getContactAvatarStoragePath(userId, personId), USER_PHOTO, {
    contentType: "image/jpeg",
  });
  await prisma.people.update({ data: { hasAvatar: true }, where: { id: personId } });
}

function storedPhoto(userId: string, personId: string): Promise<Buffer | null> {
  return storage.get(AVATARS_BUCKET, getContactAvatarStoragePath(userId, personId));
}

/** Wait until the run has read the empty name and waits for the row the user is saving. */
async function waitForBlockedRun(): Promise<void> {
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    const [lock] = await prisma.$queryRaw<Array<{ count: number }>>`
      SELECT count(*)::int AS count FROM pg_stat_activity
      WHERE wait_event_type = 'Lock' AND query LIKE '%"hasCoordinates"%'
    `;
    if (lock?.count) {
      return;
    }
  }
  assert.fail("the run did not wait for the row lock");
}

before(async () => {
  const jpeg = await sharp({
    create: { background: "#3366cc", channels: 3, height: 8, width: 8 },
  })
    .jpeg()
    .toBuffer();
  photoServer = createServer((_request, response) => {
    duringDownload().then(
      () => {
        response.writeHead(200, { "content-type": "image/jpeg" });
        response.end(jpeg);
      },
      (error: Error) => response.destroy(error),
    );
  });
  await new Promise<void>((resolve) => {
    photoServer.listen(0, "127.0.0.1", resolve);
  });
  photoUrl = `http://127.0.0.1:${(photoServer.address() as AddressInfo).port}/photo.jpg`;
  // The photo server is on loopback, which the outbound guard refuses.
  setOutboundTransportForTests({ blockList: new BlockList() });
  configureMapsClient({ apiKey: "test-key" });
  setGeocoderForTests({
    cachedGeocodeLocation: () => {
      geocoderCalls += 1;
      return Promise.resolve({
        geo: {
          city: "Prague",
          country: "Czechia",
          countryCode: "CZ",
          formattedLabel: "Prague, Czechia",
          lat: 50.0755,
          locationEwkt: "SRID=4326;POINT(14.4378 50.0755)",
          lon: 14.4378,
          name: "Prague",
          postalCode: null,
          state: null,
          stateCode: null,
        },
        timezone: "Europe/Prague",
      });
    },
    timezoneForCoordinates: () => Promise.resolve(null),
    validateStreet: () => Promise.resolve(null),
  });
});

beforeEach(() => {
  storage = createMemoryStorage();
  setStorageForTests(storage);
  geocoderCalls = 0;
  duringDownload = () => Promise.resolve();
});

after(async () => {
  resetStorageForTests();
  setGeocoderForTests(null);
  configureMapsClient(null);
  setOutboundTransportForTests(null);
  await new Promise<void>((resolve) => {
    photoServer.close(() => resolve());
  });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("enrichContact in a Bridge run", () => {
  it("fills every empty field and the photo", async () => {
    const { ctx, person } = await newPerson(EMPTY);
    await enrichContact(ctx, person.id, linkedInProfile(), run);

    assert.deepEqual(await readPerson(person.id), {
      ...FROM_LINKEDIN,
      hasAvatar: true,
      hasPoint: true,
    });
  });

  it("keeps everything the user wrote and still stores the bio", async () => {
    const { ctx, person } = await newPerson(EDITED);
    await giveUserPhoto(ctx.user.id, person.id);
    await enrichContact(ctx, person.id, linkedInProfile(), run);

    assert.deepEqual(await readPerson(person.id), { ...EDITED, hasAvatar: true, hasPoint: false });
    assert.deepEqual(await storedPhoto(ctx.user.id, person.id), USER_PHOTO);
    assert.equal(geocoderCalls, 0);
    const linkedin = await prisma.peopleLinkedin.findUnique({ where: { personId: person.id } });
    assert.equal(linkedin?.bio, "Builds bridges.");
  });

  it("fills one empty field next to edited ones and writes the sync log", async () => {
    const { ctx, person } = await newPerson({ ...EDITED, lastName: "  " });
    await enrichContact(ctx, person.id, { firstName: "Robert", lastName: "Quinn" }, run);

    const row = await readPerson(person.id);
    assert.equal(row.firstName, "Bob");
    assert.equal(row.lastName, "Quinn");
    await assertSyncLogMatchesBootstrap(ctx.user.id);
  });

  it("fills an empty location and keeps the user's timezone", async () => {
    const { ctx, person } = await newPerson({ firstName: "Bob", timezone: "America/New_York" });
    await enrichContact(ctx, person.id, linkedInProfile(), run);

    const row = await readPerson(person.id);
    assert.equal(row.location, "Prague, Czechia");
    assert.equal(row.hasPoint, true);
    assert.equal(row.timezone, "America/New_York");
  });

  it("does not take a timezone from a location it does not use", async () => {
    const { ctx, person } = await newPerson({ firstName: "Bob", location: "Brno" });
    await enrichContact(ctx, person.id, linkedInProfile(), run);

    const row = await readPerson(person.id);
    assert.equal(row.location, "Brno");
    assert.equal(row.timezone, null);
    assert.equal(row.hasPoint, false);
  });

  it("keeps a name the user saves while the run writes", async () => {
    const { ctx, person } = await newPerson({ firstName: "Bob" });
    let enriching: Promise<unknown> = Promise.resolve();
    await prisma.$transaction(async (tx) => {
      await tx.people.update({ data: { lastName: "Typed" }, where: { id: person.id } });
      enriching = enrichContact(ctx, person.id, { firstName: "Robert", lastName: "Quinn" }, run);
      await waitForBlockedRun();
    });
    await enriching;

    assert.equal((await readPerson(person.id)).lastName, "Typed");
  });

  it("keeps a photo the user uploads while the LinkedIn photo downloads", async () => {
    const { ctx, person } = await newPerson({ firstName: "Bob" });
    duringDownload = () => giveUserPhoto(ctx.user.id, person.id);
    await enrichContact(ctx, person.id, linkedInProfile(), run);

    assert.deepEqual(await storedPhoto(ctx.user.id, person.id), USER_PHOTO);
  });
});

describe("enrichContact when the user presses Enrich", () => {
  it("replaces names, location, timezone and photo, and keeps the headline", async () => {
    const { ctx, person } = await newPerson(EDITED);
    await giveUserPhoto(ctx.user.id, person.id);
    await enrichContact(ctx, person.id, linkedInProfile());

    assert.deepEqual(await readPerson(person.id), {
      ...FROM_LINKEDIN,
      hasAvatar: true,
      hasPoint: true,
      headline: "My dentist",
    });
    assert.notDeepEqual(await storedPhoto(ctx.user.id, person.id), USER_PHOTO);
  });

  it("clears a middle name LinkedIn sends as empty", async () => {
    const { ctx, person } = await newPerson(EDITED);
    await enrichContact(ctx, person.id, { firstName: "Robert", middleName: "" });

    const row = await readPerson(person.id);
    assert.equal(row.firstName, "Robert");
    assert.equal(row.middleName, null);
    assert.equal(row.lastName, "Edited");
  });
});

describe("commitLinkedInImport for a person already in Bondery", () => {
  const connectedAt = "2026-12-14T08:00:00.000Z";
  const connection = {
    company: null,
    connectedAt,
    firstName: "Robert",
    isValid: true,
    lastName: "Quinn",
    linkedinUsername: "robert-quinn",
    position: "Engineer",
  };

  async function knownPerson(edited: Partial<typeof EDITED>) {
    const { ctx, person } = await newPerson(edited);
    await prisma.peopleSocial.create({
      data: {
        handle: connection.linkedinUsername,
        personId: person.id,
        platform: "linkedin",
        userId: ctx.user.id,
      },
    });
    return { ctx, person };
  }

  async function storedConnectedAt(personId: string): Promise<string | undefined> {
    const social = await prisma.peopleSocial.findFirstOrThrow({ where: { personId } });
    return social.connectedAt?.toISOString();
  }

  it("keeps names and headline in a Bridge run, and writes the connection date", async () => {
    const { ctx, person } = await knownPerson(EDITED);
    const recorded: BridgeRunItemDraft[] = [];
    await commitLinkedInImport(ctx, [connection], {
      handle: null,
      recordItems: (items) => {
        recorded.push(...items);
        return Promise.resolve();
      },
    });

    assert.deepEqual(await readPerson(person.id), { ...EDITED, hasAvatar: false, hasPoint: false });
    assert.equal(await storedConnectedAt(person.id), connectedAt);
    assert.deepEqual(recorded, [
      { handle: "robert-quinn", outcome: "existed", personId: person.id },
    ]);
  });

  it("fills an empty headline in a Bridge run and writes the sync log", async () => {
    const { ctx, person } = await knownPerson({ firstName: "Bob", lastName: "Edited" });
    await commitLinkedInImport(ctx, [connection], run);

    const row = await readPerson(person.id);
    assert.equal(row.headline, "Engineer");
    assert.equal(row.firstName, "Bob");
    assert.equal(row.lastName, "Edited");
    await assertSyncLogMatchesBootstrap(ctx.user.id);
  });

  it("replaces names and headline when the user imports a file", async () => {
    const { ctx, person } = await knownPerson(EDITED);
    await commitLinkedInImport(ctx, [connection]);

    const row = await readPerson(person.id);
    assert.equal(row.firstName, "Robert");
    assert.equal(row.lastName, "Quinn");
    assert.equal(row.headline, "Engineer");
    assert.equal(await storedConnectedAt(person.id), connectedAt);
  });
});
