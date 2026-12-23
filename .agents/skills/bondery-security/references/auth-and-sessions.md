# Auth and sessions

Authentication and session patterns across API and clients.

## Better Auth (identity issuer)

Config: `apps/api/src/lib/auth/index.ts`

- Social providers: GitHub, LinkedIn OIDC
- Passwordless sign-in email: Better Auth `magicLink` plugin (`disableSignUp: false`, `storeToken: "hashed"`, 15-minute expiry). Tokens live in Redis secondary storage (`bondery:auth:verification:<hashed-token>`), not Postgres. A Redis index `bondery:magic-link:prev:<email-hash>` deletes the previous verification on resend. Per-email cap: 3 sends / 15 minutes (`bondery:magic-link:send:<email-hash>`).
- New-user name: OAuth copies the IdP display name onto `User.name` at create (GitHub `name` or `login`, LinkedIn OIDC `name`). Magic-link verify often creates the user with an empty name; `databaseHooks.user.create.before` then sets `User.name` to the email local-part with no case change. `user.create.after` splits that string once onto the myself `people` row (`firstName` / `lastName`) and does not update an existing myself row.
- Session: 30-day expiry, daily refresh; dual-write Postgres + Redis (`secondaryStorage`, `storeSessionInDatabase: true`, key prefix `bondery:auth:`). Redis miss falls back to Postgres — see `docs/adr/0001-better-auth-redis-secondary-storage.mdx`.
- Magic-link verify sets the **API-domain Better Auth session only**. The webapp still needs the OAuth BFF cookie (`bondery_webapp_session`) — `/login` callbacks go to `/auth/start`; `/oauth/login` callbacks go to `/oauth/consent` with the current search. Dual-session is still required after verify.
- `account.encryptOAuthTokens: true` — IdP tokens in `Account` encrypted at rest (AES-256-GCM via Better Auth secret). Do not read those columns via Prisma; use `auth.api.getAccessToken` when a plaintext provider token is required.
- OAuth 2.1 / OIDC provider with PKCE required
- Canonical resource: `BONDERY_PUBLIC_API_URL` with scope `api:access`
- Discovery lists only scopes that a third-party client can get (`advertisedMetadata.scopes_supported`, from `MCP_OAUTH_SCOPES`). MCP clients ask for every listed scope, so a scope the server refuses ends their sign-in with `invalid_scope`. `api:access` is first-party only and must never appear there. `oauth-advertised-scopes.test.ts` enforces this in CI.
- Issuer is always `BONDERY_PUBLIC_API_URL` — not `Host` / `X-Forwarded-*` (`auth/routes.ts`)

OAuth client secrets provisioned at deploy only: `apps/api/scripts/provision-oauth-clients.ts` (not runtime admin API).

## Fastify auth strategies

Registered in `apps/api/src/lib/platform/auth/strategies.ts`:

| Strategy              | Use                                     |
| --------------------- | --------------------------------------- |
| `verifySession`       | Session or OAuth resource JWT           |
| `verifyAuth`          | Session, OAuth JWT, or API key          |
| `verifyServiceSecret` | `BONDERY_PRIVATE_SERVICE_SECRET` bearer |

### No global credential pre-check

Route shells are the only auth layer ([ADR 0034](../../../../docs/adr/0034-route-shells-own-auth.mdx)). Do not add a global hook that answers 401 when credential headers are missing. It saves no I/O:

- Shell strategies run in `onRequest`, before body parsing.
- With no cookie and no Bearer, Better Auth `getSession` returns `null` after reading the cookie, before any Postgres or Redis read.
- `src/test/route-auth-coverage.test.ts` proves every `session` and `integration` route answers 401 without credentials.

If a strategy ever costs I/O with no credential present, short-circuit inside `strategies.ts`, not in a global hook.

### JWT vs opaque bearer (no fallback)

```text
Bearer token shape?
├── JWT (3 dot-separated segments) → resolveOAuthBearerUser only
│   └── failure → unauthorized (never calls getSession)
└── Opaque → auth.api.getSession (Better Auth native / mobile bearer)
```

OAuth JWT verification checks:

- JWKS signature (`jose`)
- `iss` = `BONDERY_PUBLIC_API_URL`
- `aud` = API resource identifier
- `api:access` scope present
- `client_id` in trusted set (`BONDERY_PUBLIC_OAUTH_CLIENT_ID`, `BONDERY_PUBLIC_WEBAPP_OAUTH_CLIENT_ID`, constant `bondery-bridge`)

Integration tests: `apps/api/src/test/auth-integration.test.ts` and `apps/api/src/test/auth-mcp-protocol-integration.test.ts`.

### CIMD signing keys on another origin

Anyone can publish a client document, so its `jwks_uri` must be on the `client_id` origin. The only exceptions are the exact pairs in `apps/api/src/lib/auth/cross-origin-jwks.ts`. Never add a key origin to `trustedOrigins` (that also trusts it for redirects), and never match by suffix or wildcard.

### Signed token requests (`private_key_jwt`)

ChatGPT and Gemini sign their token requests. Better Auth stores each `jti` once, under an id that it derives from a hash. Keep `advanced.database.generateId: "uuid"`: with a function the derived id is not a UUID, Postgres refuses it, and every signed token request returns 500. `oauth-signed-token-request.test.ts` covers a signed request and a replay.

## API keys

`@better-auth/api-key` plugin (`apps/api/src/lib/auth/index.ts`):

- Prefix: `bondery_key_` (`defaultPrefix`)
- Verification: `auth.api.verifyApiKey` in `verifyAuth` (`strategies.ts`)
- Permissions stored as BA JSON (`api: ["read"]` or `api: ["full"]`); product UI/API only exposes `read` and `full`
- Route allowlist: `api-key-access.ts` — integration area only
- Hard cutover: legacy `api_keys` table dropped; users must re-issue keys

API keys shown once at creation in UI — never stored in client localStorage.

## Webapp dual-session model

| Cookie                   | Domain                         | Purpose                                 |
| ------------------------ | ------------------------------ | --------------------------------------- |
| Better Auth session      | API (`BONDERY_PUBLIC_API_URL`) | Social sign-in, OAuth AS native session |
| `bondery_webapp_session` | Webapp                         | Encrypted BFF credential for RSC/BFF    |
| `bondery_oauth_flow`     | Webapp                         | PKCE verifier + state (10 min TTL)      |

**BFF session** (`apps/webapp/src/lib/auth/oauthClient.server.ts`):

- JWE (`dir` + `A256GCM`), key = SHA-256(`BONDERY_PRIVATE_WEBAPP_SESSION_SECRET`)
- `httpOnly`, `sameSite: lax`, `secure` when HTTPS
- OAuth code+PKCE against API AS; includes `resource` on authorize, exchange, refresh

**BFF proxy** (`apps/webapp/src/app/api/[[...path]]/route.ts`):

- Requires decrypted webapp session
- Forwards Bearer OAuth JWT to API — browser never holds API access token in JS for REST

**Token refresh:** `apps/webapp/src/proxy.ts` — refreshes 5 min before expiry.

**CSRF:** No explicit CSRF tokens. Mitigations: `sameSite: lax`, OAuth `state` validation, server-side Bearer injection. Document reliance — do not add cookie-authenticated API endpoints without CSRF analysis.

### Cookie names per deployment

Better Auth sets cookies on the **parent** of the webapp host (`resolveCookieDomain`): `usebondery.com` for production, `beta.usebondery.com` for beta. A browser sends production's cookie to the beta API too. With one name, the API reads the wrong session and a valid login looks missing (login loops back to `/oauth/login`, `/confirm` never sees a fresh session).

- **Rule:** two deployments that share a registrable domain must not share a cookie name. A deployment on a subdomain prefixes its cookies; the apex deployment keeps `better-auth` so no one is signed out.
- **One helper:** `resolveCookiePrefix(webappUrl)` in `@bondery/helpers/auth/resolve-cookie-domain` (`app.beta.usebondery.com` → `better-auth-beta-usebondery-com`). The API sets it as `advanced.cookiePrefix`. `resolveLastLoginMethodCookieName` applies it to the last-used login method cookie.
- **Never hard-code a cookie name.** Read it from Better Auth (`(await auth.$context).authCookies.sessionToken.name`) or the helper. A literal `better-auth.session_token` only matches production.
- **Test:** `apps/api/src/test/auth-cookie-isolation.test.ts` sends a production-named cookie before and after the real one.

## Mobile

`apps/mobile/src/lib/auth/client.ts`:

- `@better-auth/expo` — opaque bearer session token
- Native: `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`)
- Web (Expo): falls back to `localStorage` for PKCE verifier survival — flag when reviewing mobile-web flows

Deep link scheme: `bondery://` (trusted origin on API).

## Chrome extension

`apps/chrome-extension/src/lib/auth/index.ts`:

- OAuth tokens in `browser.storage.local` (persists across restarts)
- PKCE + **state CSRF check** on callback (`features/background/oauth.ts`)
- API calls: Bearer + `X-Bondery-Extension-Version` (`lib/api/transport.ts`)
- API calls only from background — enforced by `check-extension-patterns.ts`

**Review trigger:** `storage.local` vs `storage.session` tradeoff for token persistence.

## Extension version gate

`apps/api/src/lib/extension/version-check.ts`:

- The gate checks only requests that send `X-Bondery-Extension-Version`. A Bearer token does not skip it. Requests without the header (webapp, mobile, MCP, webhooks, CardDAV) are never gated.
- Extension below `MIN_EXTENSION_VERSION` (generated 3-part previous production CalVer), or a malformed version → 426 `extension_outdated`.
- A route that an outdated extension must still reach sets `config: { allowOutdatedExtension: true }`. Today only `GET /extension/manifest` does, which also exposes `latestVersion` for a non-blocking nudge.
- The gate does not authenticate and keeps no path list. Route shells own auth (see [No global credential pre-check](#no-global-credential-pre-check)).

## Service secret (internal)

`verifyServiceSecret` (`apps/api/src/lib/platform/auth/service-secret.ts`) accepts only `Authorization: Bearer <BONDERY_PRIVATE_SERVICE_SECRET>`. It compares the token with `constantTimeEqual()` (SHA-256 of both values, then `timingSafeEqual`), so the response time does not leak the secret or its length. An unset secret rejects every request. API keys are rejected.

No live route uses the `internalRoutes` shell today. Reminder digests run in-process through pg-boss.

**Enforcement:** the Biome plugin `biome/plugins/no-unsafe-secret-compare.grit` rejects `==`/`===` on secret-named values (and on `const` aliases of them) in server code.

## Auth checklist

- [ ] Route uses correct shell strategy (not custom auth in handler)
- [ ] JWT bearer never falls back to session lookup
- [ ] OAuth JWT checks `iss`, `aud`, `api:access` scope, trusted `client_id`
- [ ] Webapp secrets stay server-only; mobile/extension use PKCE
- [ ] API key verified via Better Auth; route allowlist respected
- [ ] Session cookies: `httpOnly`, appropriate `sameSite`, `secure` in prod
- [ ] A new cookie name comes from the cookie-prefix helper, so beta and production do not collide
- [ ] OAuth `state` validated on callback flows
