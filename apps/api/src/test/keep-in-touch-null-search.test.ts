/**
 * Keep-in-touch search includes a person whose last_interaction is null.
 * Count and search must return the same person. Needs migrated Postgres and functions.sql.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { getKeepInTouchOverdueCount } from "../lib/data/keep-in-touch.js";
import { searchPeopleIdsWithDb } from "../lib/data/search-prisma.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

describe("keep-in-touch search includes null last_interaction", () => {
  const userId = randomUUID();
  const personId = randomUUID();

  before(async () => {
    await prisma.user.create({
      data: { email: `lin-kit-${userId}@example.test`, id: userId },
    });
    await prisma.people.create({
      data: {
        firstName: "Nevercalled",
        id: personId,
        keepFrequencyDays: 30,
        lastInteraction: null,
        userId,
      },
    });
  });

  after(async () => {
    await prisma.user.deleteMany({ where: { id: userId } });
  });

  it("returns the same person from the overdue count and the keep-in-touch search", async () => {
    const count = await getKeepInTouchOverdueCount(prisma, userId);
    assert.equal(count, 1);

    const search = await searchPeopleIdsWithDb(prisma, userId, "Nevercalled", {
      keepInTouch: true,
      limit: 10,
    });
    assert.equal(search.error, null);
    assert.deepEqual(
      search.ranked?.map((row) => row.id),
      [personId],
    );
  });
});
