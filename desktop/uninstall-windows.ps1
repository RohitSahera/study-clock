# Remove Study Clock Windows shortcuts (keeps your local study data safe unless -DeleteData is passed)
param(
  [switch]$DeleteData
)

$ErrorActionPreference = "Continue"

$shortcuts = @(
  (Join-Path ([Environment]::GetFolderPath("Desktop")) "Study Clock.lnk"),
  (Join-Path ([Environment]::GetFolderPath("Programs")) "Study Clock.lnk"),
  (Join-Path ([Environment]::GetFolderPath("Startup")) "Study Clock.lnk")
)

foreach ($s in $shortcuts) {
  if (Test-Path $s) {
    Remove-Item $s -Force
    Write-Output "Removed shortcut: $s"
  }
}

# Request running server to shut down cleanly
try {
  Invoke-RestMethod -Uri "http://127.0.0.1:47831/_desktop/quit" -Method POST -TimeoutSec 2 | Out-Null
  Write-Output "Stopped running Study Clock server."
} catch {}

if ($DeleteData) {
  $dataDir = Join-Path $env:LOCALAPPDATA "StudyClock"
  if (Test-Path $dataDir) {
    Remove-Item $dataDir -Recurse -Force
    Write-Output "Removed local data directory: $dataDir"
  }
} else {
  Write-Output "Kept local study data safe in: $(Join-Path $env:LOCALAPPDATA 'StudyClock\data')"
}
