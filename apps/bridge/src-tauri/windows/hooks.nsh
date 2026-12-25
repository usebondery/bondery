; A newer installer replaces the version that is already there. It asks nothing, keeps the
; user signed in, and opens the app again.
; Without this, the installer offers "Uninstall before installing" first, and that runs the
; full cleanup below: an update would sign the user out and delete the local data.
; A silent install (/S) shows no page, so it already replaces the files in place.
Var ReplacesInstall
!define MUI_CUSTOMFUNCTION_GUIINIT ReplaceInstalledVersion

; The function needs $PassiveMode and $UpdateMode. The template declares them after it includes
; this file, and this macro is the first hook that it inserts after that.
!macro NSIS_HOOK_PREFINISHPAGE
  Function ReplaceInstalledVersion
    ReadRegStr $0 SHCTX "${UNINSTKEY}" "UninstallString"
    ${If} $0 != ""
    ${AndIf} $PassiveMode <> 1
      StrCpy $ReplacesInstall 1
      StrCpy $PassiveMode 1
      StrCpy $UpdateMode 1
    ${EndIf}
  FunctionEnd
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ${If} $ReplacesInstall = 1
    Call RunMainBinary
  ${EndIf}
!macroend

; Remove all Bondery Bridge data on a real uninstall (device on the server,
; keychain entry, database, LinkedIn webview data, autostart entry).
; Skipped in update mode: an update must keep the user signed in.
; The app must be closed first, or Windows keeps its files locked.
!macro NSIS_HOOK_PREUNINSTALL
  ${If} $UpdateMode <> 1
    !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
    ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --uninstall-cleanup'
  ${EndIf}
!macroend
