import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { DomainError } from "../../domains/_shared/context.js";
import { loadTestEnv } from "../../test/load-test-env.js";
import { createInteraction, deleteInteraction, updateInteraction } from "./index.js";

loadTestEnv();

const ISO_DATE = "2026-03-01T00:00:00.000Z";

describe("interaction ownership", () => {
  const ownerId = randomUUID();
  const otherId = randomUUID();
  const ownedPersonId = randomUUID();
  const foreignPersonId = randomUUID();
  const ownedInteractionId = randomUUID();

  before(async () => {
    await prisma.user.create({
      data: { email: `owner-${ownerId}@example.test`, id: ownerId },
    });
    await prisma.user.create({
      data: { email: `other-${otherId}@example.test`, id: otherId },
    });
    await prisma.people.create({
      data: { firstName: "Owned", id: ownedPersonId, userId: ownerId },
    });
    await prisma.people.create({
      data: { firstName: "Foreign", id: foreignPersonId, userId: otherId },
    });
    await prisma.interaction.create({
      data: {
        date: new Date(ISO_DATE),
        id: ownedInteractionId,
        title: "Coffee",
        type: "Coffee",
        userId: ownerId,
      },
    });
  });

  after(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [ownerId, otherId] } } });
  });

  it("404s createInteraction when a participant is foreign", async () => {
    await assert.rejects(
      () =>
        createInteraction(
          { user: { email: "a@example.com", id: ownerId } },
          {
            date: ISO_DATE,
            participantIds: [ownedPersonId, foreignPersonId],
            type: "Call",
          },
        ),
      (error: unknown) => {
        assert.ok(error instanceof DomainError);
        assert.equal(error.statusCode, 404);
        assert.equal(error.code, "contact_not_found");
        return true;
      },
    );
  });

  it("404s updateInteraction for a foreign id", async () => {
    await assert.rejects(
      () =>
        updateInteraction({ user: { email: "b@example.com", id: otherId } }, ownedInteractionId, {
          title: "Hijack",
        }),
      (error: unknown) => {
        assert.ok(error instanceof DomainError);
        assert.equal(error.statusCode, 404);
        assert.equal(error.code, "interaction_not_found");
        return true;
      },
    );
  });

  it("404s deleteInteraction for a foreign id", async () => {
    await assert.rejects(
      () =>
        deleteInteraction({ user: { email: "b@example.com", id: otherId } }, ownedInteractionId),
      (error: unknown) => {
        assert.ok(error instanceof DomainError);
        assert.equal(error.statusCode, 404);
        assert.equal(error.code, "interaction_not_found");
        return true;
      },
    );
    assert.equal(await prisma.interaction.count({ where: { id: ownedInteractionId } }), 1);
  });
});
