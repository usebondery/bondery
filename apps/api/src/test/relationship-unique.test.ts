/**
 * A second identical relationship must answer 409. That needs the unique
 * constraint on `(user_id, source_person_id, target_person_id, relationship_type)`.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { DomainError } from "../domains/_shared/context.js";
import { createRelationship } from "../domains/contacts/relationships.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

describe("createRelationship unique constraint", () => {
  const userId = randomUUID();
  const sourcePersonId = randomUUID();
  const targetPersonId = randomUUID();
  const ctx = { user: { email: `relationship-unique-${userId}@example.test`, id: userId } };

  before(async () => {
    await prisma.user.create({ data: { email: ctx.user.email, id: userId } });
    await prisma.people.createMany({
      data: [
        { firstName: "Ada", id: sourcePersonId, userId },
        { firstName: "Alan", id: targetPersonId, userId },
      ],
    });
  });

  after(async () => {
    await prisma.user.deleteMany({ where: { id: userId } });
  });

  it("answers 409 when the same relationship is created twice", async () => {
    const first = await createRelationship(ctx, sourcePersonId, targetPersonId, "friend");
    assert.equal(first.data.relationship.relationshipType, "friend");

    await assert.rejects(
      () => createRelationship(ctx, sourcePersonId, targetPersonId, "friend"),
      (error: unknown) => {
        assert.ok(error instanceof DomainError);
        assert.equal(error.statusCode, 409);
        assert.equal(error.code, "relationship_already_exists");
        return true;
      },
    );

    assert.equal(
      await prisma.peopleRelationship.count({
        where: {
          relationshipType: "friend",
          sourcePersonId,
          targetPersonId,
          userId,
        },
      }),
      1,
    );
  });
});
