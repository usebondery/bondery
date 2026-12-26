---
name: bondery-bridge
description: >
  Bondery Bridge desktop app — Tauri shell, bridge-core, LinkedIn connector
  bundle, trust boundaries, schema pipeline, Rust clippy, and unsigned v1
  release. Use when changing apps/bridge, bridge-core, packages/connectors
  LinkedIn ops, MIN_BRIDGE_VERSION, /bridge routes, NSIS uninstall, or the
  Bridge OAuth client bondery-bridge.
metadata:
  version: "1.0.0"
  namespace: bondery
---

# Bondery Bridge

Desktop tray app for macOS and Windows. It signs in to a Bondery server, connects LinkedIn in its own webview, and once a day imports new connections through server-owned runs.

Code namespace is `bridge`. User-facing webapp word is **Sync**. `/sync` is the mobile protocol.

## When to use

- Changing `apps/bridge`, `apps/bridge/src-tauri`, or `bridge-core`
- Changing LinkedIn discovery, ops, dispatch, or the IIFE bundle in `packages/connectors`
- Changing `@bondery/schemas/bridge`, `MIN_BRIDGE_VERSION`, or `/bridge` routes
- Changing NSIS uninstall, `--uninstall-cleanup`, or Remove all data
- Questions about Bridge trust boundaries, clippy, or v1 release state

## Do not activate for

- Fastify contracts the Bridge happens to call → [bondery-api](../bondery-api/SKILL.md)
- Chrome extension scrape or CWS listing → [bondery-chrome-extension](../bondery-chrome-extension/SKILL.md)
- Mobile `/sync` pull and push → [sync-architecture.md](../bondery-api/references/sync-architecture.md)
- User docs pages → [bondery-docs](../bondery-docs/SKILL.md)

## Non-negotiables

1. **Rust core owns secrets and every Bondery API call.** Refresh token lives in the macOS Keychain (`com.usebondery.bridge`), and on Windows in an encrypted file in the data folder. SQLite stores no secrets.
2. **LinkedIn webview runs only the injected bundle.** It talks to Rust through `connector_reply`. Rust validates every reply against the generated schema. The webview never sees Bondery tokens.
3. **UI webviews call typed Tauri commands only.** They make no network calls. Capability `ui.json` lists the main window commands, `tray.json` the popup commands. `linkedin-bridge.json` allows only `connector_reply` on `https://www.linkedin.com/*`.
4. **`bridge-core` has no Tauri dependency.** Keep logic and unit tests there. `cargo test -p bridge-core` must run without WebKitGTK.
5. **Contracts live once in Zod** (`@bondery/schemas/bridge`). Export JSON Schema. Generate Rust with `typify`. Do not hand-write those structs.
6. **Strict clippy.** Silence a lint only with `#[expect(clippy::name, reason = "...")]` on the smallest item. Do not use `#[allow(...)]`. Thresholds live in `apps/bridge/src-tauri/clippy.toml`.
7. **v1 is unsigned and has no updater.** `createUpdaterArtifacts` stays false. Do not create, export, or commit signing keys.
8. **Uninstall and Remove all data delete everything** the Bridge stored: server device, token family, stored refresh token, SQLite, LinkedIn webview store, autostart. People already imported stay in Bondery.
9. **NSIS pre-uninstall cleanup is skipped in update mode.** `$UpdateMode = 1` must keep sign-in, LinkedIn, and local data.
10. **Budgets are constants, not settings.** Discovery stops at the watermark or after 3 pages. At most 200 imports per run. At most 25 enrichments per run and 70 per day. Enrich gap 20–45 s. Failed profiles count against the caps. After 3 failures in a row (`MAX_ENRICH_FAILURES_IN_ROW`) the run opens no more profiles and finishes as `partial`. Stop on HTTP 429/999, checkpoint, or authwall.
11. **A background run never replaces what the user wrote** in name, headline, location, timezone, or photo. It fills empty fields only, for new and existing people. Work history, education, and the LinkedIn bio are refreshed from LinkedIn. Manual Enrich in the webapp is unchanged.

## Decision tree

| Task                                    | Read                                                             |
| --------------------------------------- | ---------------------------------------------------------------- |
| Layout, crates, packages, routes        | [references/layout.md](references/layout.md)                     |
| Trust boundaries, capabilities, secrets | [references/trust-boundaries.md](references/trust-boundaries.md) |
| Connector contract, ops, IIFE bundle    | [references/connector.md](references/connector.md)               |
| Rust checks, clippy, `#[expect]`        | [references/rust-checks.md](references/rust-checks.md)           |
| Zod → JSON Schema → typify              | [references/schema-pipeline.md](references/schema-pipeline.md)   |
| Unsigned v1, no updater, CI artifacts   | [references/release.md](references/release.md)                   |
| Header versioning and 426               | [versioning.md](../bondery-api/references/versioning.md)         |
| Tenant isolation and OAuth              | [bondery-security](../bondery-security/SKILL.md)                 |

Full index: [references/README.md](references/README.md).

## Gotchas

- `/sync` is mobile. Bridge routes are `/bridge/*` and `/me/bridge/*`.
- The default server is baked in by the shell `build.rs` from `BONDERY_PUBLIC_WEBAPP_URL` (`CoreConfig.default_server`). Do not write a public host into product code.
- Discovery is `/.well-known/bondery` → `/bridge/manifest`. The app remembers the manifest `webappUrl`, not the typed address.
- OAuth client id is the constant `bondery-bridge`. There is no env var.
- `GET /bridge/manifest` `downloads` is empty in v1. The webapp then says the app isn't available to download yet.
- WSL2 `tauri dev` builds a Linux binary. Linux is not a v1 target. Run the app on macOS or Windows.
- When `pkg-config` cannot see `webkit2gtk-4.1`, clippy runs on `bridge-core` only.
- Signed out, or after the server ended the session, the main window shows only Welcome (`allowed_view` in `launch.rs`; the page moves through `navigate_main`), and the tray menu is Sign in and Quit.
- Pause is the only user stop control. Sync now appears only when `nextAllowedAt` has passed.
- The tray icon is the colour Bondery logo with a top-right status badge. Hover text is `Bondery Bridge: {state}`. Do not draw a monochrome or edited logo. `pnpm run check:bridge-tray-icons` fails when the committed PNGs drift.
- Baseline after LinkedIn connect: one discovery request, no lease, no import, status `watching`.
- A second run with nothing new makes one discovery request, then asks once for enrichment candidates.
- Candidates are the user's people with a LinkedIn handle and no LinkedIn details. A profile with no history can be read again after about 90 days, so do not promise one read per person.
- Closing the main window hides it. Only Quit ends the process. Windows sends one `Notice.StillRunning` notice on the first close.
- Windows opens a webview popup from the tray (`tray` window). macOS uses a native menu. `bridge-core/src/shell/menu.rs` is the only source of rows.
- Photos are fetched by the core and stored as `data:` URLs. Webviews load no remote image, so do not change the CSP.
- Code namespace `bridge`. Do not put Bridge tables or routes under `sync`.
- On macOS, a release build outside `/Applications` or `~/Applications` shows Move to Applications before sign-in. Do not copy the bundle, call `xattr`, or change quarantine. Debug builds skip the check. Do not install autostart until the bundle is in Applications.
- Desktop `permission_state()` always returns granted. Do not show a "notifications are off" warning from that API. The attention switch is `notifications.attention` and `general.notifications`. Turning it on sends one test notice.

## Pre-ship checklist

- [ ] Trust boundaries unchanged: core owns secrets, LinkedIn webview has only `connector_reply`, UI has no network
- [ ] Logic stayed in `bridge-core` unless it needs Tauri
- [ ] Schema change regenerated JSON Schema and passed `pnpm run check:bridge-schemas`
- [ ] Tray icon change regenerated PNGs and passed `pnpm run check:bridge-tray-icons`
- [ ] Clippy silence uses `#[expect(..., reason)]`
- [ ] `cargo test -p bridge-core` passed
- [ ] `pnpm run check:changed` passed
- [ ] Uninstall path still skips cleanup in NSIS update mode
- [ ] No signing keys or updater artifacts added for v1
- [ ] User-visible change has a changelog entry and docs update
