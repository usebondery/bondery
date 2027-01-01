import { prisma } from "@bondery/db";
import type { FastifyBaseLogger } from "fastify";
import { accountDeleted } from "../platform/errors/http-errors.js";
import logger from "../platform/logger.js";
import { runInTransaction } from "../sync/run-in-transaction.js";
import {
  deleteOAuthArtifactsForUser,
  prepareUserDeletion,
  runUserDeleteAfter,
  type UserDeletionSnapshot,
} from "./teardown-user.js";

/**
 * Redis holds a copy of each Better Auth session, and the API trusts that copy without a look at
 * Postgres. Without this, a login of the deleted account works until it expires.
 */
async function revokeCachedSessions(userId: string, log?: FastifyBaseLogger): Promise<void> {
  try {
    // Loaded on use: the auth server is built on import and needs its secrets then.
    const { auth } = await import("./index.js");
    const { internalAdapter } = await auth.$context;
    await internalAdapter.deleteUserSessions(userId);
  } catch (error) {
    (log ?? logger).error(
      { err: error, userId },
      "Could not revoke the sessions of a deleted account",
    );
  }
}

/**
 * Delete the user and their login tokens in one step. No request can find the tokens gone and the
 * user still there, and a deletion that fails leaves the person signed in.
 */
export async function deleteUserWithTeardown(
  user: UserDeletionSnapshot,
  log?: FastifyBaseLogger,
): Promise<void> {
  await prepareUserDeletion(user, log);

  try {
    await runInTransaction(
      prisma,
      async (tx) => {
        await deleteOAuthArtifactsForUser(user.id, tx);
        const { count } = await tx.user.deleteMany({ where: { id: user.id } });
        if (count === 0) {
          // A second request, for example from another tab, deleted the account first.
          throw accountDeleted();
        }
      },
      { timeoutMs: 15_000 },
    );
  } catch (error) {
    log?.warn({ err: error, userId: user.id }, "Prisma user delete failed during account teardown");
    throw error;
  }

  await revokeCachedSessions(user.id, log);
  await runUserDeleteAfter(user, log);
}
