; Remove all Bondery Bridge data on a real uninstall (device on the server,
; keychain entry, database, LinkedIn webview data, autostart entry).
; Skipped in update mode: Tauri reruns the uninstaller with /UPDATE before it
; installs a newer version, and an update must keep the user signed in.
; The app must be closed first, or Windows keeps its files locked.
!macro NSIS_HOOK_PREUNINSTALL
  ${If} $UpdateMode <> 1
    !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
    ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --uninstall-cleanup'
  ${EndIf}
!macroend
