/**
 * Chat Quota Enforcement
 * Checks whether a user is allowed to send an AI chat message,
 * and atomically increments the counter in the same DB round-trip.
 *
 * Uses the `check_and_increment_ai_messages` Postgres RPC which combines
 * the gate check and the increment into a single UPDATE…RETURNING, eliminating
 * the TOCTOU race that would exist if check and increment were separate calls.
 */

import { prisma } from "@bondery/db";
import type { FeatureSnapshot } from "@bondery/helpers/features";
import type { DomainContext } from "../../domains/_shared/context.js";
import { domainDb } from "../../domains/_shared/domain-db.js";
import { rpcCheckAndIncrementAiMessages, rpcGetAiQuota } from "../../lib/data/rpc.js";
import { hasPremiumAccess } from "../billing/entitlements.js";

interface QuotaCheckResult {
  allowed: boolean;
  /** 0 when no cap applies on this deployment. See `isAiQuotaEnforced`. */
  limit: number;
  messagesUsed: number;
  plan: "free" | "premium";
  /** ISO timestamp of the period END, when the monthly counter resets. */
  resetAt: string | null;
}

async function resolvePremiumAccess(
  db: ReturnType<typeof domainDb>,
  userId: string,
  isPremiumOverride?: boolean,
): Promise<boolean> {
  if (isPremiumOverride !== undefined) {
    return isPremiumOverride;
  }

  const subscription = await db.subscription.findFirst({
    select: { paymentFailureCount: true, status: true },
    where: { userId },
  });

  return hasPremiumAccess(
    subscription
      ? {
          paymentFailureCount: subscription.paymentFailureCount ?? 0,
          status: subscription.status,
        }
      : null,
  );
}

/** What a deployment with no cap reports: nothing used, nothing left to use up. */
function unmeteredQuota(plan: "free" | "premium"): QuotaCheckResult {
  return { allowed: true, limit: 0, messagesUsed: 0, plan, resetAt: null };
}

/**
 * Whether a monthly AI message cap applies at all.
 *
 * A cap only makes sense where we pay for the messages. A deployment that sells nothing runs on
 * the operator's own Anthropic key and pays Anthropic directly, so there is nothing of ours to
 * meter. ADR 0038 open question 1 settles this: billing off means no limit, and a paid license,
 * not billing, is what may introduce one later.
 *
 * The snapshot is a parameter rather than a module read, because a service never reads feature
 * env keys and never reaches for the Fastify instance.
 */
export function isAiQuotaEnforced(features: FeatureSnapshot): boolean {
  return features.billing.state === "available";
}

export type { QuotaCheckResult };

/** Monthly AI messages for an account without Premium. Resets each period. */
export const FREE_MESSAGE_LIMIT = 5;

/** Monthly AI message cap for premium subscribers. */
export const PREMIUM_MESSAGE_LIMIT = 300;

/**
 * Atomically checks quota and increments the message counter.
 *
 * Both plans share one monthly counter and one limit check; only the limit
 * differs. The check and the increment run in a single DB statement, so
 * concurrent requests cannot bypass the limit.
 *
 * IMPORTANT: Because this increments unconditionally, the caller MUST check
 * `result.allowed` and abort streaming if false. The increment is not rolled
 * back — over-limit attempts are counted but blocked.
 */
export async function checkAndIncrementQuota(
  ctx: DomainContext,
  features: FeatureSnapshot,
): Promise<QuotaCheckResult> {
  const db = domainDb(ctx);
  const { user } = ctx;

  const isPremium = await resolvePremiumAccess(db, user.id);

  // No cap means no counter to keep, so this skips the RPC rather than writing a number nothing
  // reads. A deployment that turns billing on later starts counting from the row as it stands.
  if (!isAiQuotaEnforced(features)) {
    return unmeteredQuota(isPremium ? "premium" : "free");
  }

  const limit = isPremium ? PREMIUM_MESSAGE_LIMIT : FREE_MESSAGE_LIMIT;

  const row = await rpcCheckAndIncrementAiMessages(db, user.id, limit);

  return {
    allowed: row.allowed,
    limit,
    messagesUsed: row.messagesUsed,
    plan: isPremium ? "premium" : "free",
    resetAt: row.resetAt ?? null,
  };
}

/**
 * Read-only quota check — does NOT increment. Used by GET /api/subscriptions
 * to report current usage to the frontend without consuming a message.
 *
 * Both the usage and the reset instant come from `get_ai_quota`, the same SQL
 * function that gates the chat route. A date computed here instead would drift
 * from the number the chat 403 reports.
 *
 * @param userId The authenticated user's ID
 * @param features The boot feature snapshot, which decides whether a cap applies at all
 * @param isPremiumOverride Premium access the caller has already resolved
 */
export async function checkChatQuota(
  userId: string,
  features: FeatureSnapshot,
  isPremiumOverride?: boolean,
): Promise<QuotaCheckResult> {
  const db = prisma;
  const isPremium = await resolvePremiumAccess(db, userId, isPremiumOverride);

  if (!isAiQuotaEnforced(features)) {
    return unmeteredQuota(isPremium ? "premium" : "free");
  }

  const { messagesUsed, resetAt } = await rpcGetAiQuota(db, userId);

  return {
    allowed: messagesUsed < (isPremium ? PREMIUM_MESSAGE_LIMIT : FREE_MESSAGE_LIMIT),
    limit: isPremium ? PREMIUM_MESSAGE_LIMIT : FREE_MESSAGE_LIMIT,
    messagesUsed,
    plan: isPremium ? "premium" : "free",
    resetAt,
  };
}
