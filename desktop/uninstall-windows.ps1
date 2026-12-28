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

$DataRoot = if (Test-Path "D:\") { "D:\StudyClock" } else { Join-Path $env:LOCALAPPDATA "StudyClock" }
if ($DeleteData) {
  if (Test-Path $DataRoot) {
    Remove-Item $DataRoot -Recurse -Force
    Write-Output "Removed local data directory: $DataRoot"
  }
} else {
  Write-Output "Kept local study data safe in: $(Join-Path $DataRoot 'data')"
}
