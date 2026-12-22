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

Settings → General shows `This version does not check for updates.`

Windows SmartScreen: More info → Run anyway. Smart App Control blocks unsigned apps with no bypass.

NSIS `hooks.nsh`: on a real uninstall, run `bondery-bridge.exe --uninstall-cleanup`. Skip that hook when `$UpdateMode = 1`.

## Checklist

- [ ] `createUpdaterArtifacts` is still false
- [ ] No updater pubkey or signing identity landed in the tree
- [ ] CI still labels the artifacts unsigned
- [ ] Update-mode uninstall still keeps local data
