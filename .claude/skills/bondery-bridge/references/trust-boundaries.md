# Trust boundaries

## Rules

1. The Rust core owns all secrets and every call to the Bondery API.
2. The refresh token lives in the macOS Keychain, service `com.usebondery.bridge`. On Windows it lives in `secrets/` in the data folder, encrypted for the Windows user, because an MSIX uninstall deletes that folder and keeps Credential Manager entries. Account key on both: `bondery-bridge:{api_origin}:{user_id}`.
3. SQLite stores no secrets.
4. The LinkedIn webview runs only the injected bundle.
5. The LinkedIn webview talks to Rust through one command, `connector_reply`.
6. Rust validates every reply: window label, size cap (`REPLY_LIMIT` 2 MiB), request match, schema.
7. The LinkedIn webview never sees Bondery tokens.
8. UI webviews (`main`, `tray`) call typed Tauri commands only.
9. UI webviews make no network calls. CSP `connect-src` is IPC only.
10. The core fetches the two photos: LinkedIn over https from `licdn.com` only, the Bondery picture over https or loopback http. No redirects, no cookies, no token. Size and type are checked, and a failure means no photo.
11. Logs come from the two Bridge crates only, at most 2 MB, never from a webview. Log no names, emails, handles, URLs, or reply bodies. Diagnostics include the newest lines.
12. The core talks to a server over https only, or over http to this computer. `is_secure` in `bridge-core/src/api/address.rs` is the one rule. `ApiClient::send` applies it to every address and the redirect policy to every redirect, because a 307 or 308 repeats a refresh token. A new HTTP client needs the same policy or no redirects.

## Capabilities

`capabilities/ui.json`: the `main` window, listed commands, no remote URLs.

`capabilities/tray.json`: the `tray` popup, only its menu commands and events.

`capabilities/ui-macos.json`: macOS only, window dragging for the overlay title bar.

`capabilities/linkedin-bridge.json`: `local: false`, remote `https://www.linkedin.com/*`, permission `allow-connector-reply` only, window `connector-linkedin`.

A page on LinkedIn that invokes any other command must fail.

## Bundle origin guard

`packages/connectors/src/linkedin/bundle/entry.ts` returns at once when `location.origin !== "https://www.linkedin.com"`. The Vite bundle build keeps that guard as the first statement.

## OAuth

Sign-in opens the system browser. Never an embedded webview. Loopback listener binds `127.0.0.1` on a random port. Client `bondery-bridge`, PKCE, consent required.

Device routes require JWT + client `bondery-bridge` + header `X-Bondery-Bridge-Device` + version gate. Management routes stay in the `session` area so a Bridge token cannot list or revoke other computers.

## Checklist

- [ ] No Bondery token reaches a webview
- [ ] LinkedIn capability still lists only `connector_reply`
- [ ] UI CSP still blocks outbound HTTP
- [ ] `SecretStore` (Keychain on macOS, `SealedFileStore` on Windows) remains the only refresh-token store
