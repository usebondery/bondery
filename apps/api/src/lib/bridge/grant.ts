import { prisma } from "@bondery/db";

/**
 * Newest unrevoked refresh token for this session and client, then its
 * authorization code id. That id is the token family for one Bridge sign-in.
 */
export async function resolveOAuthGrantId(input: {
  clientId: string;
  sid: string;
}): Promise<string | null> {
  if (input.clientId.length === 0 || input.sid.length === 0) {
    return null;
  }

  const row = await prisma.oauthRefreshToken.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { authorizationCodeId: true },
    where: {
      clientId: input.clientId,
      revoked: null,
      sessionId: input.sid,
    },
  });
  const grantId = row?.authorizationCodeId ?? "";
  return grantId.length > 0 ? grantId : null;
}

/**
 * End one Bridge sign-in.
 * Access tokens in the family are marked revoked.
 * Refresh tokens in the family are deleted.
 * A revoked refresh token makes the provider delete every refresh token
 * for that user and client. That would sign out the other computers.
 */
export async function revokeOAuthGrant(oauthGrantId: string): Promise<void> {
  if (oauthGrantId.length === 0) {
    throw new Error("oauthGrantId is empty");
  }

  const revoked = new Date();
  await prisma.$transaction([
    prisma.oauthAccessToken.updateMany({
      data: { refreshId: null, revoked },
      where: { authorizationCodeId: oauthGrantId },
    }),
    prisma.oauthRefreshToken.deleteMany({
      where: { authorizationCodeId: oauthGrantId },
    }),
  ]);
}
