# OpenAI package limits

These limits apply to the portable package in `llm-plugins/openai`. Field placement is in [source-config.md](./source-config.md). Portal steps are in [openai-submission.md](./openai-submission.md).

## Text limits

| Field              | Limit                                                                                |
| ------------------ | ------------------------------------------------------------------------------------ |
| `displayName`      | At most 30 characters. The value is `Bondery`.                                       |
| `shortDescription` | At most 30 characters. The value is `People you mean to remember` (27 characters).   |
| `longDescription`  | At most 4000 characters.                                                             |
| `description`      | The root `plugin.description`. At most 1024 characters. OpenAI rejects a longer one. |
| `name`             | At most 64 characters. Use lowercase letters, numbers, and single hyphens.           |

Do not repeat a hyphen in `name`. Do not put the long text in `shortDescription`.

## Server

The package lists one remote MCP server. The name is `bondery`. The URL is `https://api.usebondery.com/mcp`. The `type` is `streamable-http`.

Auth sits on that server entry, at `extensions["com.openai"].auth`. The block comes from `hosts.openai.auth` in the source config:

```json
{
  "type": "oauth",
  "client": { "mode": "cimd" },
  "authorizationUrl": "https://api.usebondery.com/auth/oauth2/authorize",
  "tokenUrl": "https://api.usebondery.com/auth/oauth2/token",
  "authorizationServerBase": "https://api.usebondery.com/auth",
  "resource": "https://api.usebondery.com/mcp",
  "oidcEnabled": true,
  "oidcConfigurationUrl": "https://api.usebondery.com/auth/.well-known/openid-configuration",
  "oidcUserinfoEndpoint": "https://api.usebondery.com/auth/oauth2/userinfo",
  "oidcScopesSupported": ["openid", "profile", "email", "offline_access"],
  "baseScopes": ["openid", "email", "offline_access", "mcp:read"],
  "defaultScopes": ["openid", "email", "offline_access", "mcp:read", "mcp:write"]
}
```

OpenAI requires `authorizationUrl` and `tokenUrl` for OAuth, even when discovery metadata exists. Every URL is https, with no credentials and no fragment.

Do not add `clientId`. Do not add `clientSecret`. Do not put auth on `plugin.json`.

Why these scopes:

- `/mcp` rejects a token without `mcp:read` (`apps/api/src/lib/auth/mcp-protected-handler.ts`). Both lists carry it.
- The consent screen offers Full access only when the client requested `mcp:write`. `defaultScopes` carries it.
- `offline_access` gives refresh tokens.
- `email` supplies the `email` and `email_verified` fields OpenAI requires.
- No list requests `profile`. Bondery asks for the least personal data. `oidcScopesSupported` lists it because the API supports it.
- The OpenAI docs do not say how `baseScopes` and `defaultScopes` combine, so the lists overlap on purpose.
- `resource` matters because the API sets `enforcePerClientResources` to true.

The test `apps/api/src/test/openai-plugin-oauth.test.ts` compares each literal with the API code. It needs no database. Change the API scopes or paths and the test fails until the config matches.

## ZIP bans

The ZIP must not contain:

- hooks
- `.app.json`
- secrets
- `clientSecret`
- the word Claude in skill bodies

Do not write `.codex-plugin`. Do not write `userConfig`.

## ZIP limits

The portal enforces these limits on the uploaded ZIP. The builder checks them when it packs. `scripts/check/check-openai-zip.mjs` checks them again on the finished file.

- At most 100 MB compressed.
- At most 5000 entries.
- At most 100 MiB for each entry.
- At most 512 MiB extracted.
- A path has at most 20 segments.
- A path uses `/`, is relative, and has no `..`, no empty segment, and no backslash.
- Entries are regular files or directories only. No links, no devices.
- No encryption.
- Exactly one plugin root.

## ZIP build

`node scripts/pkg/build-llm-plugins.mjs --zip` renders the OpenAI tree in memory and packs it. It does not write the committed folders. The writer uses `node:zlib` only. It sorts entries by path, sets the timestamp to 1980-01-01, the mode to 0644, and the deflate level to 9. The same input gives the same bytes.

- `--out <path>` sets the ZIP path. The default is `.temp/bondery-openai-plugin-<version>.zip`.
- `--release-notes` adds `extensions["com.openai"].publication.release_notes` to the ZIP's `plugin.json`. The text lists the changelog entries whose area starts with `MCP` or `Plugins`, then a link to the full changelog. A production version needs its page `docs/changelog/<version>.mdx`. A release candidate falls back to `docs/changelog/unreleased.mdx`. The build fails when the text passes 4000 characters. The committed `llm-plugins/openai/plugin.json` never holds release notes.

## Icons

Each icon is square. Each side is at least 48 px. The mark is a filled tile, so one PNG serves light and dark. `logo`, `logoDark`, `composerIcon`, and `composerIconDark` all use `./assets/icon.png`.

`brandColor` and `brandColorDark` are `BRAND_PRIMARY_COLOR` from `packages/branding/src/colors.ts`. Each color needs 2:1 contrast, light on white and dark on `#212121`. The builder rejects a primary color that fails either check.

## Checklist

- [ ] `displayName` and `shortDescription` are at or under 30 characters
- [ ] `longDescription` is at or under 4000 characters
- [ ] `name` is at or under 64 characters, with lowercase letters, numbers, and single hyphens
- [ ] `description` is at or under 1024 characters
- [ ] The package lists one remote MCP server
- [ ] Auth is CIMD on the server entry, with `authorizationUrl`, `tokenUrl`, and no `clientId` or `clientSecret`
- [ ] `baseScopes` holds `mcp:read`, and the API drift test passes
- [ ] The ZIP meets the ZIP limits, and `check-openai-zip.mjs` passes
- [ ] The ZIP has no hooks, `.app.json`, secrets, `clientSecret`, or the word Claude in skill bodies
- [ ] Icons are square and at least 48 px on each side
