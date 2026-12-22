/**
 * CIMD clients that publish their signing keys on another origin than their `client_id`.
 *
 * Better Auth fetches the `jwks_uri` that a client document names, and anyone can publish a
 * document. The default same-origin rule limits where a document can make this server send
 * requests. Each entry here names one client origin and its one key origin, so no other client can
 * point at that key origin.
 *
 * Never add a key origin to `trustedOrigins`: that also trusts it for redirects.
 */
const JWKS_ORIGIN_BY_CLIENT_ORIGIN: ReadonlyMap<string, string> = new Map([
  // Gemini.
  ["https://accountlinking.google.com", "https://www.gstatic.com"],
]);

/** Better Auth calls this only for a `jwks_uri` that the same-origin rule rejects. */
export function isCrossOriginJwksUriAllowed({
  clientId,
  jwksUri,
}: {
  clientId: string;
  jwksUri: string;
}): boolean {
  if (!(URL.canParse(clientId) && URL.canParse(jwksUri))) {
    return false;
  }
  return JWKS_ORIGIN_BY_CLIENT_ORIGIN.get(new URL(clientId).origin) === new URL(jwksUri).origin;
}
