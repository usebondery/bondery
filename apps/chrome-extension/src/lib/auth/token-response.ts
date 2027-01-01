import { z } from "zod";

/** Lifetime of an access token when the server does not state one. */
const DEFAULT_TOKEN_LIFETIME_SECONDS = 3600;

export const storedTokensSchema = z.object({
  accessToken: z.string().min(1),
  expiresAt: z.number(),
  refreshToken: z.string().min(1),
});

export type StoredTokens = z.output<typeof storedTokensSchema>;

/**
 * A token response of the authorization server. Without an `access_token` there is no session,
 * so the caller must store nothing.
 */
export const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().optional(),
  refresh_token: z.string().min(1).optional(),
});

/** A refresh can omit the refresh token. Then the current one stays valid. */
export function toStoredTokens(
  response: z.output<typeof tokenResponseSchema>,
  currentRefreshToken?: string,
): StoredTokens | null {
  const refreshToken = response.refresh_token ?? currentRefreshToken;
  if (!refreshToken) {
    return null;
  }
  return {
    accessToken: response.access_token,
    expiresAt:
      Math.floor(Date.now() / 1000) + (response.expires_in ?? DEFAULT_TOKEN_LIFETIME_SECONDS),
    refreshToken,
  };
}
