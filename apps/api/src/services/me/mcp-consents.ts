import { prisma } from "@bondery/db";
import { resolveOAuthClientLogoUri } from "@bondery/helpers/auth/oauth-client-logo-uri";
import type { DomainContext } from "../../domains/_shared/context.js";
import { resolveTrustedOAuthClientIds } from "../../lib/auth/index.js";
import { notFound } from "../../lib/platform/errors/http-errors.js";
import { runInTransaction } from "../../lib/sync/run-in-transaction.js";

function firstPartyClientIds(): Set<string> {
  return resolveTrustedOAuthClientIds() ?? new Set();
}

export async function listMcpConsents(userId: string) {
  const excluded = [...firstPartyClientIds()];
  const rows = await prisma.oauthConsent.findMany({
    include: {
      client: { select: { icon: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
    where: {
      userId,
      ...(excluded.length > 0 ? { clientId: { notIn: excluded } } : {}),
    },
  });

  const consents = rows.map((row) => {
    const createdAt = row.createdAt ?? new Date(0);
    return {
      clientId: row.clientId,
      clientName: row.client.name?.trim() || row.clientId,
      createdAt: createdAt.toISOString(),
      id: row.id,
      logoUri: resolveOAuthClientLogoUri(row.client.icon),
      scopes: row.scopes,
      updatedAt: (row.updatedAt ?? createdAt).toISOString(),
    };
  });

  return { consents, totalCount: consents.length };
}

export async function revokeMcpConsent(ctx: DomainContext, consentId: string): Promise<void> {
  const excluded = [...firstPartyClientIds()];
  const existing = await prisma.oauthConsent.findFirst({
    where: {
      id: consentId,
      userId: ctx.user.id,
      ...(excluded.length > 0 ? { clientId: { notIn: excluded } } : {}),
    },
  });

  if (!existing) {
    throw notFound("Not found", "not_found");
  }

  // JWTs stay valid until expiry (verification is JWKS-only). Revoking
  // stored refresh/access rows stops new tokens from this client.
  const revokedAt = new Date();
  await runInTransaction(
    prisma,
    async (tx) => {
      await tx.oauthConsent.delete({ where: { id: existing.id } });
      await tx.oauthRefreshToken.updateMany({
        data: { revoked: revokedAt },
        where: { clientId: existing.clientId, userId: ctx.user.id },
      });
      await tx.oauthAccessToken.updateMany({
        data: { revoked: revokedAt },
        where: { clientId: existing.clientId, userId: ctx.user.id },
      });
    },
    { timeoutMs: 15_000 },
  );
}
