/**
 * Tag, group and membership writes are one transaction each. Needs a migrated Postgres.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import type { DomainContext } from "../domains/_shared/context.js";
import { upsertPeopleGroupMemberships } from "../domains/_shared/people-groups.js";
import { upsertPeopleTagMemberships } from "../domains/_shared/people-tags.js";
import { createGroup } from "../domains/groups/create-group.js";
import { deleteGroup } from "../domains/groups/delete-group.js";
import { updateGroup } from "../domains/groups/update-group.js";
import { createTag } from "../domains/tags/create-tag.js";
import { deleteTag } from "../domains/tags/delete-tag.js";
import { updateTag } from "../domains/tags/update-tag.js";
import { failingDb } from "./failing-db.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const userIds: string[] = [];

async function newUser(): Promise<DomainContext> {
  const id = randomUUID();
  const email = `tag-group-write-${id}@example.test`;
  await prisma.user.create({ data: { email, id, name: "Tag Group Write" } });
  userIds.push(id);
  return { user: { email, id } };
}

async function snapshot(userId: string) {
  return {
    groups: await prisma.group.findMany({ orderBy: { id: "asc" }, where: { userId } }),
    log: await prisma.syncChangeLog.count({ where: { userId } }),
    memberships: await prisma.peopleTag.findMany({ orderBy: { id: "asc" }, where: { userId } }),
    tags: await prisma.tag.findMany({ orderBy: { id: "asc" }, where: { userId } }),
  };
}

after(async () => {
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("tag and group writes are atomic", () => {
  it("leaves no tag when the sync log write fails", async () => {
    const ctx = await newUser();
    const before = await snapshot(ctx.user.id);

    await assert.rejects(
      createTag({ ...ctx, db: failingDb("syncChangeLog", "createMany") }, { label: "Friends" }),
    );

    assert.deepEqual(await snapshot(ctx.user.id), before);
  });

  it("keeps the old label when a tag update log write fails", async () => {
    const ctx = await newUser();
    const created = await createTag(ctx, { label: "Old" });
    const before = await snapshot(ctx.user.id);

    await assert.rejects(
      updateTag({ ...ctx, db: failingDb("syncChangeLog", "createMany") }, created.data.tag.id, {
        label: "New",
      }),
    );

    assert.deepEqual(await snapshot(ctx.user.id), before);
  });

  it("keeps the tag and memberships when a tag delete log write fails", async () => {
    const ctx = await newUser();
    const tag = await createTag(ctx, { label: "Keep" });
    const person = await prisma.people.create({
      data: { firstName: "Ada", id: randomUUID(), userId: ctx.user.id },
    });
    await upsertPeopleTagMemberships(ctx, tag.data.tag.id, [person.id]);
    const before = await snapshot(ctx.user.id);

    await assert.rejects(
      deleteTag({ ...ctx, db: failingDb("syncChangeLog", "createMany") }, tag.data.tag.id),
    );

    assert.deepEqual(await snapshot(ctx.user.id), before);
  });

  it("leaves no group when the sync log write fails", async () => {
    const ctx = await newUser();
    const before = await snapshot(ctx.user.id);

    await assert.rejects(
      createGroup(
        { ...ctx, db: failingDb("syncChangeLog", "createMany") },
        { color: "#3B82F6", emoji: "A", label: "Team" },
      ),
    );

    assert.deepEqual(await snapshot(ctx.user.id), before);
  });

  it("keeps the old group label when a group update log write fails", async () => {
    const ctx = await newUser();
    const created = await createGroup(ctx, { color: "#3B82F6", emoji: "A", label: "Old" });
    const before = await snapshot(ctx.user.id);

    await assert.rejects(
      updateGroup({ ...ctx, db: failingDb("syncChangeLog", "createMany") }, created.data.group.id, {
        label: "New",
      }),
    );

    assert.deepEqual(await snapshot(ctx.user.id), before);
  });

  it("keeps the group when a group delete log write fails", async () => {
    const ctx = await newUser();
    const group = await createGroup(ctx, { color: "#3B82F6", emoji: "A", label: "Team" });
    const before = await snapshot(ctx.user.id);

    await assert.rejects(
      deleteGroup({ ...ctx, db: failingDb("syncChangeLog", "createMany") }, group.data.group.id),
    );

    assert.deepEqual(await snapshot(ctx.user.id), before);
  });

  it("leaves no membership when a tag member log write fails", async () => {
    const ctx = await newUser();
    const tag = await createTag(ctx, { label: "Members" });
    const person = await prisma.people.create({
      data: { firstName: "Ada", id: randomUUID(), userId: ctx.user.id },
    });
    const before = await snapshot(ctx.user.id);

    await assert.rejects(
      upsertPeopleTagMemberships(
        { ...ctx, db: failingDb("syncChangeLog", "createMany") },
        tag.data.tag.id,
        [person.id],
      ),
    );

    assert.deepEqual(await snapshot(ctx.user.id), before);
  });

  it("leaves no group membership when the log write fails", async () => {
    const ctx = await newUser();
    const group = await createGroup(ctx, { color: "#3B82F6", emoji: "A", label: "Team" });
    const person = await prisma.people.create({
      data: { firstName: "Ada", id: randomUUID(), userId: ctx.user.id },
    });
    const beforeCount = await prisma.peopleGroup.count({ where: { userId: ctx.user.id } });
    const beforeLog = await prisma.syncChangeLog.count({ where: { userId: ctx.user.id } });

    await assert.rejects(
      upsertPeopleGroupMemberships(
        { ...ctx, db: failingDb("syncChangeLog", "createMany") },
        group.data.group.id,
        [person.id],
      ),
    );

    assert.equal(await prisma.peopleGroup.count({ where: { userId: ctx.user.id } }), beforeCount);
    assert.equal(await prisma.syncChangeLog.count({ where: { userId: ctx.user.id } }), beforeLog);
  });
});
