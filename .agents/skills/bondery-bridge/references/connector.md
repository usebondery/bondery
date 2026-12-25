# Connector contract and bundle

## Trait

`bridge-core` `Connector` is provider-agnostic. LinkedIn is connector `#1`. Policy constants live on `LinkedInConnector::policy`.

`ConnectorHost` owns webview lifecycle. Production host is the Tauri LinkedIn window. Tests use a fake host.

## Ops

`packages/connectors/src/linkedin/ops.ts`:

| Op         | Role                                                      |
| ---------- | --------------------------------------------------------- |
| `session`  | Read the signed-in LinkedIn account                       |
| `baseline` | One discovery request after connect. No lease. No import. |
| `discover` | Walk recent connections. Stop at watermark or 3 pages.    |
| `enrich`   | Read one profile. At most 25 per run, 70 per day.         |

Discovery lives in `discover/connections.ts`. `sortType=RECENTLY_ADDED` is mandatory. Page size 100. Resolve `*elements` URNs from `included`. Treat URNs as opaque.

## Dispatch

`bridge/dispatch.ts` handles envelopes from `@bondery/schemas/bridge`. The IIFE entry is `bundle/entry.ts`. Vite library build: `packages/connectors/vite.bundle.config.mjs` → `dist/linkedin.iife.js`. Bundle size budget is under 150 KB.

Rust injects that file into the LinkedIn webview. The bundle sends the reply as a JSON string, so Rust can check its size before it parses it.

Page loads, replies, closes, and deadlines of the LinkedIn window go through one queue with one consumer (`connectors/inbox.rs`). Webview handlers only post to it. Deadlines: `OP_DEADLINE_MS` 30 s, `RUN_OP_DEADLINE_MS` 90 s.

## Failure stops

| Signal                                   | Status                                                        |
| ---------------------------------------- | ------------------------------------------------------------- |
| HTTP 429 or 999                          | `throttled`. Keep finished items. Do not write the watermark. |
| `/checkpoint`, `/authwall`, `/challenge` | `auth_required`. Never attempt a login.                       |
| Account restricted                       | `restricted`. Notify once.                                    |

## Checklist

- [ ] New provider work implements `Connector`, not a second IPC path
- [ ] Bundle still starts with the LinkedIn origin guard
- [ ] Discovery still requires `sortType=RECENTLY_ADDED`
- [ ] Selectors stay in the connector registry (`check:connector-selectors`)
