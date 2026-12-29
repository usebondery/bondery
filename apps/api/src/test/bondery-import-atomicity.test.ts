/**
 * A Bondery ZIP import commits every row in one transaction. Needs a migrated Postgres.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { remapImportId } from "@bondery/helpers/ids";
import type { DomainContext } from "../domains/_shared/context.js";
import { applyBonderyImport } from "../domains/me/import.js";
import { resetStorageForTests, setStorageForTests } from "../lib/storage/get-storage.js";
import { failingDb } from "./failing-db.js";
import { loadTestEnv } from "./load-test-env.js";
import { PERSON_ID, TAG_ID } from "./me-import-constants.js";
import { aliceZipBuffer, bobMyself } from "./me-import-fixtures.js";
import { createMemoryStorage } from "./memory-storage.js";

loadTestEnv();

const userIds: string[] = [];

async function newUser(): Promise<DomainContext> {
  const id = randomUUID();
  const email = `bondery-import-${id}@example.test`;
  await prisma.user.create({ data: { email, id, name: "Bondery Import" } });
  await prisma.people.create({
    data: { ...bobMyself(), id, userId: id },
  });
  userIds.push(id);
  return { user: { email, id } };
}

after(async () => {
  resetStorageForTests();
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("bondery ZIP import is atomic", () => {
  it("leaves no imported rows when a late membership insert fails", async () => {
    setStorageForTests(createMemoryStorage());
    const ctx = await newUser();
    const zipBuffer = await aliceZipBuffer();
    const beforePeople = await prisma.people.count({ where: { userId: ctx.user.id } });
    const beforeLog = await prisma.syncChangeLog.count({ where: { userId: ctx.user.id } });

    await assert.rejects(
      applyBonderyImport({ ...ctx, db: failingDb("peopleTag", "createManyAndReturn") }, zipBuffer),
    );

    assert.equal(await prisma.people.count({ where: { userId: ctx.user.id } }), beforePeople);
    assert.equal(await prisma.group.count({ where: { userId: ctx.user.id } }), 0);
    assert.equal(await prisma.syncChangeLog.count({ where: { userId: ctx.user.id } }), beforeLog);
  });

  it("imports the same ZIP twice without duplicating people", async () => {
    setStorageForTests(createMemoryStorage());
    const ctx = await newUser();
    const zipBuffer = await aliceZipBuffer();

    const first = await applyBonderyImport(ctx, zipBuffer);
    const peopleCount = await prisma.people.count({ where: { userId: ctx.user.id } });
    const second = await applyBonderyImport(ctx, zipBuffer);

    assert.ok(first.importResult.people.inserted > 0);
    assert.equal(second.importResult.people.inserted, 0);
    assert.equal(await prisma.people.count({ where: { userId: ctx.user.id } }), peopleCount);
  });

  it("attaches memberships to an existing tag with the same label", async () => {
    setStorageForTests(createMemoryStorage());
    const ctx = await newUser();
    const existingTagId = randomUUID();
    await prisma.tag.create({
      data: { id: existingTagId, label: "vip", userId: ctx.user.id },
    });
    const zipBuffer = await aliceZipBuffer();

    await applyBonderyImport(ctx, zipBuffer);

    const tags = await prisma.tag.findMany({ where: { userId: ctx.user.id } });
    const personId = remapImportId({
      sourceId: PERSON_ID,
      table: "people",
      userId: ctx.user.id,
    });
    const memberships = await prisma.peopleTag.findMany({
      where: { personId, userId: ctx.user.id },
    });

    assert.equal(tags.length, 1);
    assert.equal(tags[0]?.id, existingTagId);
    assert.equal(memberships.length, 1);
    assert.equal(memberships[0]?.tagId, existingTagId);
    assert.notEqual(
      existingTagId,
      remapImportId({ sourceId: TAG_ID, table: "tags", userId: ctx.user.id }),
    );
  });

  it("keeps existing LinkedIn history when the person already has another row id", async () => {
    setStorageForTests(createMemoryStorage());
    const ctx = await newUser();
    const personId = remapImportId({
      sourceId: PERSON_ID,
      table: "people",
      userId: ctx.user.id,
    });
    const existingLinkedinId = randomUUID();
    await prisma.people.create({
      data: { firstName: "Ada", id: personId, userId: ctx.user.id },
    });
    await prisma.peopleLinkedin.create({
      data: { id: existingLinkedinId, personId, userId: ctx.user.id },
    });
    await prisma.peopleWorkHistory.create({
      data: {
        companyName: "Existing Co",
        id: randomUUID(),
        peopleLinkedinId: existingLinkedinId,
        userId: ctx.user.id,
      },
    });
    const zipBuffer = await aliceZipBuffer();

    await applyBonderyImport(ctx, zipBuffer);

    const linkedin = await prisma.peopleLinkedin.findMany({ where: { userId: ctx.user.id } });
    const work = await prisma.peopleWorkHistory.findMany({ where: { userId: ctx.user.id } });
    const education = await prisma.peopleEducationHistory.findMany({
      where: { userId: ctx.user.id },
    });

    assert.equal(linkedin.length, 1);
    assert.equal(linkedin[0]?.id, existingLinkedinId);
    assert.equal(work.length, 1);
    assert.equal(work[0]?.companyName, "Existing Co");
    assert.equal(education.length, 0);
  });
});
