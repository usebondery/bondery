# Layout

## App

```text
apps/bridge/                      Tauri 2 app, package "@bondery/bridge"
  src/                            webview UI (React 19, Mantine 9)
  src-tauri/
    Cargo.toml                    workspace members: ".", "crates/bridge-core"
    tauri.conf.json               identifier com.usebondery.bridge
    capabilities/ui.json          main window
    capabilities/ui-macos.json    macOS title bar drag
    capabilities/tray.json        tray popup
    capabilities/linkedin-bridge.json
    schemas/*.json                generated from @bondery/schemas/bridge
    windows/hooks.nsh             NSIS_HOOK_PREUNINSTALL
    crates/bridge-core/           no Tauri dependency
```

`bridge-core` modules: `account/`, `api/`, `store` via settings and sync state, `sync/`, `connector.rs`, `secrets` via the macOS Keychain or an encrypted file on Windows.

`WebviewWindowBuilder::build` deadlocks on Windows from a sync command or event handler. Create windows only from `async` functions in `shell/windows.rs` and the popup module.

Tauri shell modules stay thin: tray, windows, notifications, autostart, `connectors/{host,bridge}.rs`.

## Shared packages

| Path                                        | Role                                  |
| ------------------------------------------- | ------------------------------------- |
| `packages/schemas/src/bridge/`              | Zod contracts                         |
| `packages/connectors/src/linkedin/`         | discovery, ops, dispatch, IIFE bundle |
| `packages/helpers` `MIN_BRIDGE_VERSION`     | 426 floor, currently `0.1.0`          |
| `packages/helpers` `BRIDGE_OAUTH_CLIENT_ID` | constant `bondery-bridge`             |

## Server

| Path                                                | Role                                      |
| --------------------------------------------------- | ----------------------------------------- |
| `apps/api/src/lib/bridge/`                          | manifest, version check, lease, retention |
| `apps/api/src/routes/bridge/`                       | device-side routes, area `bridge`         |
| `apps/api/src/routes/me/bridge/`                    | management routes, area `session`         |
| `apps/webapp/.../settings/.../SyncSection.tsx`      | webapp Sync section                       |
| `apps/webapp/src/app/.well-known/bondery/route.ts`  | 308 to API manifest                       |
| `apps/website/src/app/.well-known/bondery/route.ts` | 308 to API manifest                       |

## Local data

| OS      | Directory                                             |
| ------- | ----------------------------------------------------- |
| macOS   | `~/Library/Application Support/com.usebondery.bridge` |
| Windows | `%APPDATA%\com.usebondery.bridge`                     |

SQLite file: `bridge.sqlite`. LinkedIn webview store: `webview/linkedin` under that directory.

## Checklist

- [ ] New Bridge code uses the `bridge` namespace
- [ ] Tauri-free logic lives in `bridge-core`
- [ ] Generated schema JSON stays in `apps/bridge/src-tauri/schemas/`
