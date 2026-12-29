/**
 * Reviewer access revocation.
 *
 * Revocation is not just "stop bypassing SMTP". A live session lasts 30 days
 * and Better Auth refreshes the cookie daily, so a grant that ends must also
 * end the sessions and OAuth tokens the reviewer already holds.
 *
 * The ban is the load-bearing part: Better Auth enforces `banned` in
 * `session.create.before`, which covers GitHub, passkey, magic link, and
 * refresh-token sign-in through one lever.
 */
import { prisma } from "@bondery/db";
import type { FastifyBaseLogger } from "fastify";
import { deleteOAuthArtifactsForUser } from "../auth/teardown-user.js";
import { runInTransaction } from "../sync/run-in-transaction.js";

const BAN_REASON = "reviewer access ended";

export type RevokeReviewerResult = {
  banned: number;
  label: string;
  reviewerAccessId: string;
  userId: string;
};

/** End one grant: mark revoked, ban the user, drop sessions and OAuth tokens. */
export async function revokeReviewerGrant(
  reviewerAccessId: string,
  log?: FastifyBaseLogger,
): Promise<RevokeReviewerResult | null> {
  const grant = await prisma.reviewerAccess.findUnique({
    select: { id: true, label: true, userId: true },
    where: { id: reviewerAccessId },
  });
  if (!grant) {
    return null;
  }

  await runInTransaction(
    prisma,
    async (tx) => {
      await tx.reviewerAccess.update({
        data: { revokedAt: new Date() },
        where: { id: grant.id },
      });
      await tx.user.update({
        data: { banned: true, banReason: BAN_REASON },
        where: { id: grant.userId },
      });
      await tx.session.deleteMany({ where: { userId: grant.userId } });
      await tx.apikey.updateMany({
        data: { enabled: false },
        where: { referenceId: grant.userId },
      });
      await deleteOAuthArtifactsForUser(grant.userId, tx);
    },
    { timeoutMs: 15_000 },
  );

  log?.info(
    { label: grant.label, reviewerAccessId: grant.id, userId: grant.userId },
    "reviewer access revoked",
  );

  return {
    banned: 1,
    label: grant.label,
    reviewerAccessId: grant.id,
    userId: grant.userId,
  };
}

/**
 * Nightly sweep: revoke every grant that expired or was revoked but whose user
 * is still able to sign in. Returns the number of accounts banned.
 */
export async function revokeEndedReviewerGrants(log?: FastifyBaseLogger) {
  const now = new Date();
  const ended = await prisma.reviewerAccess.findMany({
    select: { id: true, label: true, user: { select: { banned: true } }, userId: true },
    where: {
      OR: [{ expiresAt: { lte: now } }, { revokedAt: { not: null } }],
    },
  });

  const toRevoke = ended.filter((grant) => !grant.user.banned);
  for (const grant of toRevoke) {
    await revokeReviewerGrant(grant.id, log);
  }
  const banned = toRevoke.length;

  log?.info({ banned, scanned: ended.length }, "reviewer access sweep complete");
  return banned;
}
