# Study Clock — Native Windows Always-on-Top Timer Widget & System Tray
param(
  [string]$ServerUrl = "http://127.0.0.1:47831",
  [switch]$StartHidden
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$IconPath = Join-Path $ScriptDir "study-clock.ico"
$DataRoot = if ($env:STUDY_CLOCK_DATA_DIR) { Split-Path -Parent $env:STUDY_CLOCK_DATA_DIR } else { Join-Path $env:LOCALAPPDATA "StudyClock" }
$WidgetStatePath = Join-Path $DataRoot "widget-state.json"

function Get-LocalDateStr {
  return (Get-Date).ToString("yyyy-MM-dd")
}

function Load-WidgetPos {
  try {
    if (Test-Path $WidgetStatePath) {
      return (Get-Content $WidgetStatePath -Raw | ConvertFrom-Json)
    }
  } catch {}
  return $null
}

function Save-WidgetPos([int]$x, [int]$y) {
  try {
    New-Item -ItemType Directory -Force -Path $DataRoot | Out-Null
    @{ x = $x; y = $y } | ConvertTo-Json -Compress | Set-Content -Path $WidgetStatePath -Encoding UTF8
  } catch {}
}

function Invoke-ClockApi([string]$Method, [string]$Path, $BodyObj = $null) {
  try {
    $uri = "$ServerUrl$Path"
    $params = @{
      Uri = $uri
      Method = $Method
      TimeoutSec = 3
      UseBasicParsing = $true
    }
    if ($null -ne $BodyObj) {
      $params.ContentType = "application/json; charset=utf-8"
      $params.Body = ($BodyObj | ConvertTo-Json -Depth 10 -Compress)
    }
    return Invoke-RestMethod @params
  } catch {
    return $null
  }
}

function Open-MainWindow {
  $url = "$ServerUrl/"
  $appBrowsers = @(
    "$env:ProgramFiles (x86)\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "$env:ProgramFiles (x86)\Google\Chrome\Application\chrome.exe"
  )
  foreach ($b in $appBrowsers) {
    if (Test-Path $b) {
      Start-Process -FilePath $b -ArgumentList "--app=$url", "--window-size=1180,780" | Out-Null
      return
    }
  }
  Start-Process $url | Out-Null
}

function Format-Elapsed([double]$ms) {
  if ($ms -lt 0) { $ms = 0 }
  $totalSec = [math]::Floor($ms / 1000)
  $h = [math]::Floor($totalSec / 3600)
  $m = [math]::Floor(($totalSec % 3600) / 60)
  $s = $totalSec % 60
  return ("{0:00}:{1:00}:{2:00}" -f [int]$h, [int]$m, [int]$s)
}

function Get-CurrentMs($state) {
  if (-not $state) { return 0 }
  $acc = [double]($state.accumulatedMs)
  if ($state.status -eq "running" -and $state.startedAtMs) {
    $nowMs = [double]([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())
    return $acc + [math]::Max(0, ($nowMs - [double]$state.startedAtMs))
  }
  return $acc
}

# Colors matching Study Clock dark palette
$bgColor      = [System.Drawing.Color]::FromArgb(15, 20, 25)
$borderColor  = [System.Drawing.Color]::FromArgb(40, 52, 66)
$btnBg        = [System.Drawing.Color]::FromArgb(26, 35, 45)
$btnHover     = [System.Drawing.Color]::FromArgb(38, 50, 64)
$textPrimary  = [System.Drawing.Color]::FromArgb(241, 245, 249)
$textMuted    = [System.Drawing.Color]::FromArgb(148, 163, 184)
$emerald      = [System.Drawing.Color]::FromArgb(16, 185, 129)
$amber        = [System.Drawing.Color]::FromArgb(245, 158, 11)
$slate        = [System.Drawing.Color]::FromArgb(100, 116, 139)

# Prevent duplicate widget instances
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "Local\StudyClockDesktopWidget", [ref]$createdNew)
if (-not $createdNew) {
  exit 0
}

# Build Floating Form
$form = New-Object System.Windows.Forms.Form
$form.Text = "Study Clock"
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
$form.Size = New-Object System.Drawing.Size(268, 118)
$form.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
$form.TopMost = $true
$form.ShowInTaskbar = $false
$form.BackColor = $bgColor
$form.Opacity = 0.96
if (Test-Path $IconPath) {
  $form.Icon = New-Object System.Drawing.Icon($IconPath)
}

$savedPos = Load-WidgetPos
$workArea = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
if ($savedPos -and $null -ne $savedPos.x -and $null -ne $savedPos.y) {
  $px = [math]::Max($workArea.Left, [math]::Min($workArea.Right - $form.Width, [int]$savedPos.x))
  $py = [math]::Max($workArea.Top, [math]::Min($workArea.Bottom - $form.Height, [int]$savedPos.y))
  $form.Location = New-Object System.Drawing.Point($px, $py)
} else {
  $form.Location = New-Object System.Drawing.Point(($workArea.Right - $form.Width - 20), ($workArea.Bottom - $form.Height - 20))
}

# Paint subtle hairline border
$form.Add_Paint({
  param($s, $e)
  $pen = New-Object System.Drawing.Pen($borderColor, 1)
  $e.Graphics.DrawRectangle($pen, 0, 0, $s.Width - 1, $s.Height - 1)
  $pen.Dispose()
})

# Status Dot + Header Label
$dot = New-Object System.Windows.Forms.Label
$dot.Text = [char]0x25CF
$dot.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Regular)
$dot.ForeColor = $slate
$dot.Location = New-Object System.Drawing.Point(14, 10)
$dot.Size = New-Object System.Drawing.Size(14, 18)

$taskLabel = New-Object System.Windows.Forms.Label
$taskLabel.Text = "Study Clock"
$taskLabel.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Regular)
$taskLabel.ForeColor = $textMuted
$taskLabel.Location = New-Object System.Drawing.Point(29, 10)
$taskLabel.Size = New-Object System.Drawing.Size(196, 18)
$taskLabel.AutoEllipsis = $true

$hideBtn = New-Object System.Windows.Forms.Label
$hideBtn.Text = [char]0x2014
$hideBtn.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Bold)
$hideBtn.ForeColor = $textMuted
$hideBtn.Location = New-Object System.Drawing.Point(238, 8)
$hideBtn.Size = New-Object System.Drawing.Size(20, 20)
$hideBtn.TextAlign = [System.Drawing.ContentAlignment]::MiddleCenter
$hideBtn.Cursor = [System.Windows.Forms.Cursors]::Hand

# Big Clock Display
$timeLabel = New-Object System.Windows.Forms.Label
$timeLabel.Text = "00:00:00"
$timeLabel.Font = New-Object System.Drawing.Font("Consolas", 25, [System.Drawing.FontStyle]::Bold)
$timeLabel.ForeColor = $textPrimary
$timeLabel.Location = New-Object System.Drawing.Point(14, 30)
$timeLabel.Size = New-Object System.Drawing.Size(240, 42)
$timeLabel.TextAlign = [System.Drawing.ContentAlignment]::MiddleLeft

function New-WidgetButton([string]$text, [int]$x, [int]$w, $fg = $null) {
  $b = New-Object System.Windows.Forms.Button
  $b.Text = $text
  $b.Location = New-Object System.Drawing.Point($x, 78)
  $b.Size = New-Object System.Drawing.Size($w, 28)
  $b.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
  $b.FlatAppearance.BorderSize = 1
  $b.FlatAppearance.BorderColor = $borderColor
  $b.FlatAppearance.MouseOverBackColor = $btnHover
  $b.BackColor = $btnBg
  $b.ForeColor = if ($null -ne $fg) { $fg } else { $textPrimary }
  $b.Font = New-Object System.Drawing.Font("Segoe UI", 8.5, [System.Drawing.FontStyle]::Bold)
  $b.Cursor = [System.Windows.Forms.Cursors]::Hand
  $b.TabStop = $false
  return $b
}

$toggleBtn = New-WidgetButton "Start" 14 82 $emerald
$doneBtn   = New-WidgetButton "Finish" 102 74 $textPrimary
$openBtn   = New-WidgetButton "Open" 182 72 $textMuted

$form.Controls.AddRange(@($dot, $taskLabel, $hideBtn, $timeLabel, $toggleBtn, $doneBtn, $openBtn))

# Dragging support
$script:dragging = $false
$script:dragStart = New-Object System.Drawing.Point(0, 0)
$dragHandlerDown = {
  param($s, $e)
  if ($e.Button -eq [System.Windows.Forms.MouseButtons]::Left) {
    $script:dragging = $true
    $script:dragStart = $e.Location
  }
}
$dragHandlerMove = {
  param($s, $e)
  if ($script:dragging) {
    $screenPt = $s.PointToScreen($e.Location)
    $form.Location = New-Object System.Drawing.Point(
      ($screenPt.X - $script:dragStart.X - ($s.Left)),
      ($screenPt.Y - $script:dragStart.Y - ($s.Top))
    )
  }
}
$dragHandlerUp = {
  param($s, $e)
  if ($script:dragging) {
    $script:dragging = $false
    Save-WidgetPos $form.Left $form.Top
  }
}
foreach ($ctrl in @($form, $dot, $taskLabel, $timeLabel)) {
  $ctrl.Add_MouseDown($dragHandlerDown)
  $ctrl.Add_MouseMove($dragHandlerMove)
  $ctrl.Add_MouseUp($dragHandlerUp)
}

# Shared state
$script:activeState = $null
$script:connected = $false

function Sync-FromServer {
  $res = Invoke-ClockApi "GET" ("/api/bootstrap?localDate=" + (Get-LocalDateStr))
  if ($res -and (-not $res.locked) -and $res.active) {
    $script:activeState = $res.active
    $script:connected = $true
  } elseif ($res -and $res.locked) {
    $script:connected = $true
    $taskLabel.Text = "Locked - click Open"
  } else {
    $script:connected = $false
  }
  Update-Ui
}

function Update-Ui {
  if (-not $script:connected) {
    $dot.ForeColor = $slate
    $taskLabel.Text = "Offline (starting...)"
    $toggleBtn.Text = "Start"
    $toggleBtn.ForeColor = $textMuted
    return
  }
  $st = $script:activeState
  if (-not $st) { return }
  $elapsed = Get-CurrentMs $st
  $timeLabel.Text = Format-Elapsed $elapsed

  $name = if ($st.taskName -and $st.taskName.Trim()) { $st.taskName.Trim() } else { "Study Clock" }
  $taskLabel.Text = $name

  if ($st.status -eq "running") {
    $dot.ForeColor = $emerald
    $toggleBtn.Text = "Pause"
    $toggleBtn.ForeColor = $amber
  } elseif ($st.status -eq "paused") {
    $dot.ForeColor = $amber
    $toggleBtn.Text = "Resume"
    $toggleBtn.ForeColor = $emerald
  } else {
    $dot.ForeColor = $slate
    $toggleBtn.Text = "Start"
    $toggleBtn.ForeColor = $emerald
  }
  $doneBtn.Enabled = ($elapsed -ge 1000)
}

function Invoke-ToggleTimer {
  if (-not $script:activeState) { Sync-FromServer }
  if (-not $script:activeState) { return }
  $st = $script:activeState
  $nowMs = [double]([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())

  if ($st.status -eq "running") {
    $acc = [double]$st.accumulatedMs + [math]::Max(0, $nowMs - [double]$st.startedAtMs)
    $st.status = "paused"
    $st.accumulatedMs = $acc
    $st.startedAtMs = $null
    $st.lastPausedAtMs = $nowMs
    $st.pauseCount = [int]$st.pauseCount + 1
  } elseif ($st.status -eq "paused") {
    if ($st.lastPausedAtMs) {
      $st.totalPausedMs = [double]$st.totalPausedMs + [math]::Max(0, $nowMs - [double]$st.lastPausedAtMs)
    }
    $st.status = "running"
    $st.startedAtMs = $nowMs
    $st.lastPausedAtMs = $null
  } else {
    $st.id = "ses_" + [Guid]::NewGuid().ToString("N").Substring(0, 12)
    $st.status = "running"
    $st.startedAtMs = $nowMs
    $st.sessionStartIso = [DateTimeOffset]::UtcNow.ToString("o")
    $st.accumulatedMs = 0
    $st.pauseCount = 0
    $st.totalPausedMs = 0
    if (-not $st.taskName -or -not $st.taskName.Trim()) {
      $st.taskName = "Focused Study"
    }
  }
  $res = Invoke-ClockApi "PUT" "/api/active" $st
  if ($res -and $res.active) {
    $script:activeState = $res.active
    Update-Ui
  }
}

function Invoke-FinishSession {
  if (-not $script:activeState) { return }
  $st = $script:activeState
  $elapsed = Get-CurrentMs $st
  if ($elapsed -lt 1000) { return }
  $nowIso = [DateTimeOffset]::UtcNow.ToString("o")
  $payload = @{
    taskName = if ($st.taskName -and $st.taskName.Trim()) { $st.taskName.Trim() } else { "Focused Study" }
    category = if ($st.category) { $st.category } else { "Study" }
    durationMs = [math]::Round($elapsed)
    pausedMs = [math]::Round([double]$st.totalPausedMs)
    pauseCount = [int]$st.pauseCount
    distractionCount = [int]$st.distractionCount
    startedAt = if ($st.sessionStartIso) { $st.sessionStartIso } else { $nowIso }
    endedAt = $nowIso
    localDate = Get-LocalDateStr
    resetActive = $true
  }
  $res = Invoke-ClockApi "POST" "/api/sessions" $payload
  if ($res -and $res.active) {
    $script:activeState = $res.active
    Update-Ui
    $tray.ShowBalloonTip(2000, "Session Saved", "Logged $([math]::Round($elapsed / 60000, 1)) min to Study Clock.", [System.Windows.Forms.ToolTipIcon]::Info)
  }
}

# Wire buttons
$toggleBtn.Add_Click({ Invoke-ToggleTimer })
$doneBtn.Add_Click({ Invoke-FinishSession })
$openBtn.Add_Click({ Open-MainWindow })
$hideBtn.Add_Click({ $form.Hide() })
$timeLabel.Add_DoubleClick({ Open-MainWindow })

# System Tray Icon & Context Menu
$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Text = "Study Clock"
$tray.Visible = $true
if (Test-Path $IconPath) {
  $tray.Icon = New-Object System.Drawing.Icon($IconPath)
} else {
  $tray.Icon = [System.Drawing.SystemIcons]::Application
}

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$miOpen   = $menu.Items.Add("Open Study Clock")
$miWidget = $menu.Items.Add("Show / Hide Floating Timer")
$miToggle = $menu.Items.Add("Start / Pause Timer")
$null = $menu.Items.Add("-")
$miData   = $menu.Items.Add("Open Local Data Folder")
$miQuit   = $menu.Items.Add("Quit Study Clock")

$miOpen.Add_Click({ Open-MainWindow })
$miWidget.Add_Click({
  if ($form.Visible) { $form.Hide() } else { $form.Show(); $form.BringToFront() }
})
$miToggle.Add_Click({ Invoke-ToggleTimer })
$miData.Add_Click({
  $d = Join-Path $DataRoot "data"
  New-Item -ItemType Directory -Force -Path $d | Out-Null
  Start-Process "explorer.exe" $d | Out-Null
})
$miQuit.Add_Click({
  Invoke-ClockApi "POST" "/_desktop/quit" | Out-Null
  $tray.Visible = $false
  $tray.Dispose()
  $tickTimer.Stop()
  $syncTimer.Stop()
  $form.Close()
  [System.Windows.Forms.Application]::Exit()
})

$tray.ContextMenuStrip = $menu
$tray.Add_DoubleClick({ Open-MainWindow })

# Timers: fast UI tick (250ms) + server sync (2000ms)
$tickTimer = New-Object System.Windows.Forms.Timer
$tickTimer.Interval = 250
$tickTimer.Add_Tick({ Update-Ui })

$syncTimer = New-Object System.Windows.Forms.Timer
$syncTimer.Interval = 2000
$syncTimer.Add_Tick({ Sync-FromServer })

Sync-FromServer
$tickTimer.Start()
$syncTimer.Start()

$form.Add_FormClosing({
  param($s, $e)
  Save-WidgetPos $form.Left $form.Top
  $tray.Visible = $false
  $tray.Dispose()
})

if (-not $StartHidden) {
  [System.Windows.Forms.Application]::Run($form)
} else {
  $form.WindowState = [System.Windows.Forms.FormWindowState]::Normal
  $form.Add_Shown({ $form.Hide() })
  [System.Windows.Forms.Application]::Run($form)
}

$mutex.ReleaseMutex()
$mutex.Dispose()
