/**
 * Reviewer access revocation against real Postgres.
 *
 * Revoking a grant must end live access, not just future magic links. Better
 * Auth enforces `user.banned` in `session.create.before`, so the ban covers
 * GitHub, passkey, magic link, and refresh-token sign-in.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { generateId } from "@bondery/helpers/ids";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const { revokeEndedReviewerGrants, revokeReviewerGrant } = await import(
  "../lib/bootstrap/revoke-expired-reviewers.js"
);

const FAIL_FUNCTION = "reviewer_revocation_test_fail";
const FAIL_TRIGGER = "reviewer_revocation_test_fail_trigger";
const FORCED_FAILURE_RE = /forced token delete failure/u;

/** Makes the delete of this user's access tokens fail, the last part of a revocation. */
async function failTokenDeletesOf(userId: string): Promise<void> {
  await prisma.$executeRawUnsafe(`
    CREATE OR REPLACE FUNCTION ${FAIL_FUNCTION}() RETURNS trigger AS $$
    BEGIN
      IF OLD.user_id = '${userId}'::uuid THEN
        RAISE EXCEPTION 'reviewer revocation test: forced token delete failure';
      END IF;
      RETURN OLD;
    END;
    $$ LANGUAGE plpgsql`);
  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER ${FAIL_TRIGGER}
    BEFORE DELETE ON oauth_access_token
    FOR EACH ROW EXECUTE FUNCTION ${FAIL_FUNCTION}()`);
}

async function restoreTokenDeletes(): Promise<void> {
  await prisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS ${FAIL_TRIGGER} ON oauth_access_token`);
  await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS ${FAIL_FUNCTION}()`);
}

describe("reviewer access revocation", () => {
  const createdUserIds: string[] = [];
  const createdReviewerAccessIds: string[] = [];

  async function seedGrant(options: {
    email: string;
    expiresAt: Date;
    revokedAt?: Date | null;
  }): Promise<{ reviewerAccessId: string; userId: string }> {
    const userId = generateId();
    await prisma.user.create({
      data: { email: options.email, emailVerified: true, id: userId, name: "Reviewer" },
    });
    createdUserIds.push(userId);

    const grant = await prisma.reviewerAccess.create({
      data: {
        createdBy: "test",
        email: options.email,
        expiresAt: options.expiresAt,
        id: generateId(),
        label: "Anthropic",
        revokedAt: options.revokedAt ?? null,
        userId,
      },
    });
    createdReviewerAccessIds.push(grant.id);

    return { reviewerAccessId: grant.id, userId };
  }

  async function seedSession(userId: string): Promise<string> {
    const sessionId = generateId();
    await prisma.session.create({
      data: {
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        id: sessionId,
        token: `test-${sessionId}`,
        userId,
      },
    });
    return sessionId;
  }

  before(() => {
    assert.ok(prisma, "prisma client required");
  });

  after(async () => {
    if (createdReviewerAccessIds.length > 0) {
      await prisma.reviewerAccess.deleteMany({ where: { id: { in: createdReviewerAccessIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.session.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
  });

  it("revokes one grant, bans the user, and drops sessions", async () => {
    const { reviewerAccessId, userId } = await seedGrant({
      email: `revoke-one-${generateId()}@example.test`,
      expiresAt: new Date(Date.now() + 60_000),
    });
    await seedSession(userId);

    const result = await revokeReviewerGrant(reviewerAccessId);
    assert.ok(result);
    assert.equal(result.userId, userId);

    const user = await prisma.user.findUnique({ select: { banned: true }, where: { id: userId } });
    assert.equal(user?.banned, true);

    const grant = await prisma.reviewerAccess.findUnique({
      select: { revokedAt: true },
      where: { id: reviewerAccessId },
    });
    assert.ok(grant?.revokedAt);

    const sessions = await prisma.session.count({ where: { userId } });
    assert.equal(sessions, 0);
  });

  it("sweeps expired grants only", async () => {
    const expired = await seedGrant({
      email: `revoke-expired-${generateId()}@example.test`,
      expiresAt: new Date(Date.now() - 60_000),
    });
    const active = await seedGrant({
      email: `revoke-active-${generateId()}@example.test`,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    await seedSession(expired.userId);
    await seedSession(active.userId);

    await revokeEndedReviewerGrants();

    const expiredUser = await prisma.user.findUnique({
      select: { banned: true },
      where: { id: expired.userId },
    });
    assert.equal(expiredUser?.banned, true);
    assert.equal(await prisma.session.count({ where: { userId: expired.userId } }), 0);

    const activeUser = await prisma.user.findUnique({
      select: { banned: true },
      where: { id: active.userId },
    });
    assert.equal(activeUser?.banned, false);
    assert.equal(await prisma.session.count({ where: { userId: active.userId } }), 1);
  });

  it("returns null for an unknown grant", async () => {
    assert.equal(await revokeReviewerGrant(generateId()), null);
  });
});

describe("reviewer access revocation atomicity", () => {
  const userId = generateId();
  const reviewerAccessId = generateId();
  const clientId = `revoke-atomic-${generateId()}`;
  const email = `revoke-atomic-${userId}@example.test`;

  before(async () => {
    await prisma.user.create({
      data: { email, emailVerified: true, id: userId, name: "Reviewer" },
    });
    await prisma.reviewerAccess.create({
      data: {
        createdBy: "test",
        email,
        expiresAt: new Date(Date.now() - 60_000),
        id: reviewerAccessId,
        label: "Anthropic",
        userId,
      },
    });
    await prisma.session.create({
      data: {
        expiresAt: new Date(Date.now() + 60_000),
        id: generateId(),
        token: `test-${generateId()}`,
        userId,
      },
    });
    await prisma.oauthClient.create({ data: { clientId, id: generateId() } });
    await prisma.oauthAccessToken.create({
      data: {
        clientId,
        id: generateId(),
        requestedUserInfoClaims: [],
        resources: [],
        scopes: [],
        token: `test-${generateId()}`,
        userId,
      },
    });
  });

  after(async () => {
    await restoreTokenDeletes();
    await prisma.oauthAccessToken.deleteMany({ where: { clientId } });
    await prisma.oauthClient.deleteMany({ where: { clientId } });
    await prisma.reviewerAccess.deleteMany({ where: { id: reviewerAccessId } });
    await prisma.user.deleteMany({ where: { id: userId } });
  });

  async function state() {
    const user = await prisma.user.findUnique({ select: { banned: true }, where: { id: userId } });
    const grant = await prisma.reviewerAccess.findUnique({
      select: { revokedAt: true },
      where: { id: reviewerAccessId },
    });
    return {
      banned: user?.banned === true,
      revoked: Boolean(grant?.revokedAt),
      sessions: await prisma.session.count({ where: { userId } }),
      tokens: await prisma.oauthAccessToken.count({ where: { userId } }),
    };
  }

  it("changes nothing when the login tokens cannot be deleted, so the next run repeats it", async () => {
    await failTokenDeletesOf(userId);
    await assert.rejects(revokeReviewerGrant(reviewerAccessId), FORCED_FAILURE_RE);
    assert.deepEqual(await state(), { banned: false, revoked: false, sessions: 1, tokens: 1 });

    await restoreTokenDeletes();
    await revokeReviewerGrant(reviewerAccessId);
    assert.deepEqual(await state(), { banned: true, revoked: true, sessions: 0, tokens: 0 });
  });
});
