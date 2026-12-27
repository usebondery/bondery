# Installs the newest local Bondery Bridge build on Windows, and leaves exactly one Bridge.
#
#   pnpm run bridge:install               build, replace the installed version, start it
#   pnpm run bridge:install -SkipBuild    install the last build
#   pnpm run bridge:clean                 only remove test copies
#
# The installed app keeps its data, so an update does not sign you out. A test copy has its own
# product name ("Bondery Bridge <something>") and identifier ("com.usebondery.bridge.<something>").
# Test copies are removed completely, with their data.
param([switch]$SkipBuild, [switch]$CleanOnly, [switch]$CleanDataOnly)

$ErrorActionPreference = "Stop"
$product = "Bondery Bridge"
$identifier = "com.usebondery.bridge"
$repo = (Resolve-Path "$PSScriptRoot\..\..").Path
$bridge = Join-Path $repo "apps\bridge"
$bundle = Join-Path $bridge "src-tauri\target\release\bundle\nsis"
$runKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
$uninstallKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall"

function Get-BridgeInstall {
  Get-ChildItem $uninstallKey | ForEach-Object { Get-ItemProperty $_.PSPath } |
    Where-Object { $_.PSObject.Properties["DisplayName"] -and $_.DisplayName -match "^$product( .+)?$" }
}

function Get-RunEntry {
  (Get-Item $runKey).Property | Where-Object { $_ -match "^$product( .+)?$" } |
    ForEach-Object { [pscustomobject]@{ Name = $_; Path = ((Get-ItemProperty $runKey).$_ -replace '^"([^"]+)".*$', '$1') } }
}

# Only a name with something after the last dot is a test copy. Do not use -Filter here: Windows
# also matches "name" for the filter "name.*", and that folder is the data of the installed app.
function Get-TestDataFolder {
  Get-ChildItem $env:APPDATA, $env:LOCALAPPDATA -Directory |
    Where-Object { $_.Name -match "^$([regex]::Escape($identifier))\..+$" }
}

function Stop-Exe([string]$path) {
  Get-Process | Where-Object { $_.Path -eq $path } | ForEach-Object {
    Stop-Process -Id $_.Id -Force
    $null = $_.WaitForExit(10000)
  }
}

function Remove-TestCopy {
  foreach ($copy in @(Get-BridgeInstall | Where-Object { $_.DisplayName -ne $product })) {
    Write-Output "Uninstall $($copy.DisplayName)"
    $exe = $copy.UninstallString.Trim('"')
    # /UPDATE skips the full cleanup: all copies share one keychain name, so it would sign out
    # the installed app. The rest of the test copy is removed here.
    Start-Process $exe -ArgumentList "/S", "/UPDATE", "_?=$(Split-Path $exe)" -Wait
    foreach ($place in [Environment]::GetFolderPath("Programs"), [Environment]::GetFolderPath("Desktop")) {
      Remove-Item (Join-Path $place "$($copy.DisplayName).lnk") -Force -ErrorAction SilentlyContinue
    }
    Remove-Item (Split-Path $exe) -Recurse -Force -ErrorAction SilentlyContinue
  }
  foreach ($entry in @(Get-RunEntry | Where-Object { $_.Name -ne $product })) {
    Write-Output "Remove $($entry.Name)"
    Stop-Exe $entry.Path
    Remove-ItemProperty $runKey -Name $entry.Name
    if (Test-Path $entry.Path) { Remove-Item $entry.Path -Force }
  }
  Remove-TestData
}

function Remove-TestData {
  # The WebView2 processes close a moment after the app and hold their files until then.
  foreach ($folder in @(Get-TestDataFolder)) {
    Write-Output "Remove data $($folder.FullName)"
    for ($try = 0; (Test-Path $folder.FullName) -and $try -lt 20; $try++) {
      Remove-Item $folder.FullName -Recurse -Force -ErrorAction SilentlyContinue
      Start-Sleep -Milliseconds 250
    }
  }
}

function Assert-OneBridge([bool]$installed) {
  $installs = @(Get-BridgeInstall)
  $extra = @($installs | Where-Object { $_.DisplayName -ne $product }) +
    @(Get-RunEntry | Where-Object { $_.Name -ne $product }) +
    @(Get-TestDataFolder)
  if ($extra.Count -gt 0) { throw "A test copy is still on this computer: $($extra | Out-String)" }
  if ($installed -and $installs.Count -ne 1) { throw "Expected one installed Bridge, found $($installs.Count)." }
}

# For the test of this script: leaves the registry and the processes alone.
if ($CleanDataOnly) {
  Remove-TestData
  exit 0
}

Remove-TestCopy
if ($CleanOnly) {
  Assert-OneBridge $false
  Write-Output "No test copies left."
  exit 0
}

if (-not $SkipBuild) {
  # Old installers would stay next to the new one after a version change.
  if (Test-Path $bundle) { Remove-Item "$bundle\*-setup.exe" -Force }
  Push-Location $bridge
  try {
    $arguments = @("--config", "src-tauri/tauri.unsigned.conf.json")
    # A release trusts public certificates only. The local .test server has a local one.
    if (Select-String -Path ".env.production.local" -Pattern "^BONDERY_PUBLIC_WEBAPP_URL=https://[^/]+\.test/?$" -Quiet) {
      $arguments += "--features", "local-ca"
    }
    pnpm exec tauri build @arguments
    if ($LASTEXITCODE -ne 0) { throw "The Bridge build failed." }
  } finally { Pop-Location }
}

$setup = @(Get-ChildItem "$bundle\*-setup.exe" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending)
if ($setup.Count -eq 0) { throw "No installer in $bundle. Run without -SkipBuild." }
# Not -Wait: it also waits for the app that the installer starts.
$process = Start-Process $setup[0].FullName -ArgumentList "/S", "/UPDATE", "/R" -PassThru
$null = $process.Handle # keeps the exit code readable
if (-not $process.WaitForExit(120000)) { throw "The installer did not finish in two minutes." }
if ($process.ExitCode -ne 0) { throw "The installer ended with code $($process.ExitCode)." }

Assert-OneBridge $true
$exe = Join-Path (Get-BridgeInstall).InstallLocation.Trim('"') "bondery-bridge.exe"
if ((Get-Item $exe).VersionInfo.ProductVersion -ne $setup[0].VersionInfo.ProductVersion) {
  throw "The installed Bridge is not the version from $($setup[0].Name)."
}
Write-Output "Installed $($setup[0].Name). It is the only Bridge on this computer."
