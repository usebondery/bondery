# Release state (v1)

v1 ships unsigned. There is no Tauri updater, no `latest.json`, and no notarisation.

| Item                 | v1 state                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------ |
| macOS                | Unsigned. `tauri.unsigned.conf.json` sets `signingIdentity` to `-`.                        |
| Windows              | Unsigned NSIS, per-user install.                                                           |
| Updater              | Off. `createUpdaterArtifacts` is `false` in `tauri.conf.json`.                             |
| Manifest `downloads` | Empty array.                                                                               |
| CI                   | `.github/workflows/bridge-build.yml` builds unsigned macOS universal DMG and Windows NSIS. |

Do not create, export, or commit signing keys or certificates. A human stores those in Infisical when a signed release is in scope.

No Bridge build checks for updates. The Microsoft Store will update the Windows app, so Settings says nothing about updates.

Windows SmartScreen: More info → Run anyway. Smart App Control blocks unsigned apps with no bypass.

NSIS `hooks.nsh`: on a real uninstall, run `bondery-bridge.exe --uninstall-cleanup`. Skip that hook when `$UpdateMode = 1`.

An installer that finds an installed version replaces it: no questions, sign-in and data stay, and the app opens again. `hooks.nsh` turns on `$PassiveMode` and `$UpdateMode` for this. Without it, Tauri offers "Uninstall before installing" first, and that runs the full cleanup.

## Version

The Bridge has the product version. `apps/bridge/src-tauri/Cargo.toml` holds it once, in `[workspace.package]`, and `tauri.conf.json` has none so that Tauri reads it from there. `pnpm run sync-version` writes it. Do not edit it by hand: `check:versions` fails on a difference.

## One Bridge on a computer

- Install a local build with `pnpm run bridge:install` (Windows). It replaces the installed version. Do not start a built `.exe` by hand: it adds its own autostart entry and tray icon.
- A release trusts public certificates only. A build for the local `.test` server needs `--features local-ca`, or sign-in fails with the code `tls`. `bridge:install` adds it when the build address ends in `.test`.
- A test copy that must not touch the installed app needs its own product name (`Bondery Bridge <something>`) and identifier (`com.usebondery.bridge.<something>`). Remove it with `pnpm run bridge:clean` in the same session.
- On macOS, all copies share the keychain service `com.usebondery.bridge`. Never run the uninstaller or `--uninstall-cleanup` of a test copy: it signs out the installed app.

## Checklist

- [ ] `createUpdaterArtifacts` is still false
- [ ] No updater pubkey or signing identity landed in the tree
- [ ] CI still labels the artifacts unsigned
- [ ] Update-mode uninstall still keeps local data
- [ ] A newer installer over an older version keeps the sign-in and leaves one installed app
- [ ] No test copy is left (`pnpm run bridge:clean`)
