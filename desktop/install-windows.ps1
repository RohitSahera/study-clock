# Install Study Clock as a Windows Desktop Application (Shortcuts + Crisp Icon + Optional Startup)
param(
  [switch]$RunAtStartup
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$IconPath = Join-Path $ScriptDir "study-clock.ico"
$LaunchVbs = Join-Path $ScriptDir "launch.vbs"
$DataDir = if (Test-Path "D:\") { "D:\StudyClock\data" } else { Join-Path $env:LOCALAPPDATA "StudyClock\data" }

New-Item -ItemType Directory -Force -Path $DataDir | Out-Null

# 1. Generate a crisp 64x64 Study Clock ICO directly in code
$size = 64
$bmp = New-Object System.Drawing.Bitmap($size, $size)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::Transparent)

# Dark slate rounded tile
$bgBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(15, 20, 25))
$g.FillEllipse($bgBrush, 2, 2, 60, 60)

# Emerald progress ring
$trackPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(38, 50, 64), 5)
$g.DrawArc($trackPen, 10, 10, 44, 44, 0, 360)

$ringPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(16, 185, 129), 5)
$ringPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$ringPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$g.DrawArc($ringPen, 10, 10, 44, 44, -90, 255)

# Crisp clock hands
$handPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(241, 245, 249), 3.5)
$handPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$handPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$g.DrawLine($handPen, 32, 32, 32, 19)
$g.DrawLine($handPen, 32, 32, 42, 36)

$centerBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(16, 185, 129))
$g.FillEllipse($centerBrush, 29, 29, 6, 6)

$g.Dispose()

# Save as proper ICO wrapping PNG frame
$pngMs = New-Object System.IO.MemoryStream
$bmp.Save($pngMs, [System.Drawing.Imaging.ImageFormat]::Png)
$pngBytes = $pngMs.ToArray()
$pngMs.Dispose()
$bmp.Dispose()

$fs = [System.IO.File]::Create($IconPath)
$bw = New-Object System.IO.BinaryWriter($fs)
# ICONDIR header
$bw.Write([uint16]0)        # reserved
$bw.Write([uint16]1)        # type: icon
$bw.Write([uint16]1)        # count: 1 image
# ICONDIRENTRY
$bw.Write([byte]$size)      # width
$bw.Write([byte]$size)      # height
$bw.Write([byte]0)          # color count
$bw.Write([byte]0)          # reserved
$bw.Write([uint16]1)        # planes
$bw.Write([uint16]32)       # bpp
$bw.Write([uint32]$pngBytes.Length)
$bw.Write([uint32]22)       # offset
$bw.Write($pngBytes)
$bw.Close()
$fs.Close()

# 2. Create Desktop + Start Menu shortcuts pointing to silent launcher
$WshShell = New-Object -ComObject WScript.Shell
$targets = @(
  (Join-Path ([Environment]::GetFolderPath("Desktop")) "Study Clock.lnk"),
  (Join-Path ([Environment]::GetFolderPath("Programs")) "Study Clock.lnk")
)

foreach ($lnkPath in $targets) {
  $shortcut = $WshShell.CreateShortcut($lnkPath)
  $shortcut.TargetPath = "$env:WINDIR\System32\wscript.exe"
  $shortcut.Arguments = "`"$LaunchVbs`""
  $shortcut.WorkingDirectory = $ScriptDir
  $shortcut.IconLocation = "$IconPath,0"
  $shortcut.Description = "Study Clock — Local Desktop Focus Timer & Insights"
  $shortcut.Save()
  Write-Output "Installed shortcut: $lnkPath"
}

if ($RunAtStartup) {
  $startupLnk = Join-Path ([Environment]::GetFolderPath("Startup")) "Study Clock.lnk"
  $sc = $WshShell.CreateShortcut($startupLnk)
  $sc.TargetPath = "$env:WINDIR\System32\wscript.exe"
  $sc.Arguments = "`"$LaunchVbs`" --background"
  $sc.WorkingDirectory = $ScriptDir
  $sc.IconLocation = "$IconPath,0"
  $sc.Description = "Study Clock Background Service & Tray"
  $sc.Save()
  Write-Output "Installed startup shortcut: $startupLnk"
}

Write-Output ""
Write-Output "Study Clock installed cleanly!"
Write-Output "  Local data directory: $DataDir"
Write-Output "  Icon: $IconPath"
Write-Output "  Launch from Desktop or Start Menu -> Study Clock"
