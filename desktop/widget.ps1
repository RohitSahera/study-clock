# Study Clock — WPF Floating Timer Widget & System Tray (matches Study Clock design system)
param(
  [string]$ServerUrl = "http://127.0.0.1:47831",
  [switch]$StartHidden
)

Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$IconPath = Join-Path $ScriptDir "study-clock.ico"
$DataRoot = if ($env:STUDY_CLOCK_DATA_DIR) {
  Split-Path -Parent $env:STUDY_CLOCK_DATA_DIR
} elseif (Test-Path "D:\") {
  "D:\StudyClock"
} else {
  Join-Path $env:LOCALAPPDATA "StudyClock"
}
$WidgetStatePath = Join-Path $DataRoot "widget-state.json"

# Single-instance guard
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "Local\StudyClockDesktopWidgetWpf", [ref]$createdNew)
if (-not $createdNew) { exit 0 }

function Get-LocalDateStr { return (Get-Date).ToString("yyyy-MM-dd") }

function Load-WidgetPos {
  try {
    if (Test-Path $WidgetStatePath) {
      return (Get-Content $WidgetStatePath -Raw | ConvertFrom-Json)
    }
  } catch {}
  return $null
}

function Save-WidgetPos([double]$x, [double]$y) {
  try {
    New-Item -ItemType Directory -Force -Path $DataRoot | Out-Null
    @{ x = [math]::Round($x); y = [math]::Round($y) } | ConvertTo-Json -Compress | Set-Content -Path $WidgetStatePath -Encoding UTF8
  } catch {}
}

function Invoke-ClockApi([string]$Method, [string]$Path, $BodyObj = $null) {
  try {
    $params = @{
      Uri = "$ServerUrl$Path"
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
      Start-Process -FilePath $b -ArgumentList "--app=$url", "--window-size=1220,820" | Out-Null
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
  if ($h -ge 1) {
    return ("{0}:{1:00}:{2:00}" -f [int]$h, [int]$m, [int]$s)
  }
  return ("{0:00}:{1:00}" -f [int]$m, [int]$s)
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

function ConvertFrom-Hex([string]$hex) {
  return [System.Windows.Media.BrushConverter]::new().ConvertFromString($hex)
}

# Build true hardware-accelerated WPF Window with 20px rounded corners + drop shadow
[xml]$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="Study Clock"
        Width="324" Height="202"
        WindowStyle="None"
        AllowsTransparency="True"
        Background="Transparent"
        Topmost="True"
        ShowInTaskbar="False"
        ResizeMode="NoResize"
        UseLayoutRounding="True"
        SnapsToDevicePixels="True"
        TextOptions.TextFormattingMode="Display"
        TextOptions.TextRenderingMode="ClearType">

  <Window.Resources>
    <Style x:Key="PillBtn" TargetType="Button">
      <Setter Property="Height" Value="30"/>
      <Setter Property="FontFamily" Value="Segoe UI"/>
      <Setter Property="FontSize" Value="12"/>
      <Setter Property="FontWeight" Value="SemiBold"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="BorderThickness" Value="1"/>
      <Setter Property="Padding" Value="12,0"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="Bd"
                    Background="{TemplateBinding Background}"
                    BorderBrush="{TemplateBinding BorderBrush}"
                    BorderThickness="{TemplateBinding BorderThickness}"
                    CornerRadius="15"
                    Padding="{TemplateBinding Padding}">
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True">
                <Setter TargetName="Bd" Property="Opacity" Value="0.88"/>
              </Trigger>
              <Trigger Property="IsPressed" Value="True">
                <Setter TargetName="Bd" Property="Opacity" Value="0.76"/>
              </Trigger>
              <Trigger Property="IsEnabled" Value="False">
                <Setter TargetName="Bd" Property="Opacity" Value="0.45"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>

    <Style x:Key="IconBtn" TargetType="Button">
      <Setter Property="Width" Value="26"/>
      <Setter Property="Height" Value="26"/>
      <Setter Property="Background" Value="Transparent"/>
      <Setter Property="BorderThickness" Value="0"/>
      <Setter Property="FontFamily" Value="Segoe UI"/>
      <Setter Property="FontSize" Value="12"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="Bd" Background="{TemplateBinding Background}" CornerRadius="8">
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True">
                <Setter TargetName="Bd" Property="Background" Value="#20808080"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
  </Window.Resources>

  <!-- Outer margin allows clean soft drop shadow without clipping -->
  <Grid Margin="14">
    <Border x:Name="Card"
            CornerRadius="20"
            Background="#FAFFFFFF"
            BorderBrush="#1A141413"
            BorderThickness="1">
      <Border.Effect>
        <DropShadowEffect BlurRadius="22" ShadowDepth="6" Direction="270" Opacity="0.22" Color="#000000"/>
      </Border.Effect>

      <Grid Margin="16,14,14,15">
        <Grid.RowDefinitions>
          <RowDefinition Height="Auto"/>
          <RowDefinition Height="*"/>
          <RowDefinition Height="Auto"/>
        </Grid.RowDefinitions>

        <!-- Row 0: Task header + subtle icon buttons -->
        <Grid Grid.Row="0">
          <Grid.ColumnDefinitions>
            <ColumnDefinition Width="Auto"/>
            <ColumnDefinition Width="*"/>
            <ColumnDefinition Width="Auto"/>
          </Grid.ColumnDefinitions>

          <Ellipse x:Name="StatusDot" Grid.Column="0" Width="7" Height="7" Fill="#71706B" VerticalAlignment="Center" Margin="0,0,7,0"/>
          <TextBlock x:Name="TaskText" Grid.Column="1" Text="Ready to focus"
                     FontFamily="Segoe UI" FontSize="11.5" FontWeight="SemiBold"
                     Foreground="#71706B" VerticalAlignment="Center"
                     TextTrimming="CharacterEllipsis"/>

          <StackPanel Grid.Column="2" Orientation="Horizontal" VerticalAlignment="Center">
            <Button x:Name="OpenIconBtn" Style="{StaticResource IconBtn}" ToolTip="Open Study Clock" Foreground="#71706B" Content="&#x2197;"/>
            <Button x:Name="HideIconBtn" Style="{StaticResource IconBtn}" ToolTip="Hide to system tray" Foreground="#71706B" Content="&#x2013;" Margin="1,0,0,0"/>
          </StackPanel>
        </Grid>

        <!-- Row 1: Crisp circular progress ring + live timer + meta -->
        <Grid Grid.Row="1" Margin="0,8,0,12">
          <Grid.ColumnDefinitions>
            <ColumnDefinition Width="Auto"/>
            <ColumnDefinition Width="*"/>
          </Grid.ColumnDefinitions>

          <Grid Grid.Column="0" Width="54" Height="54" Margin="0,0,14,0" VerticalAlignment="Center">
            <Ellipse x:Name="RingTrack" Width="46" Height="46" Stroke="#EAE8E1" StrokeThickness="4" HorizontalAlignment="Center" VerticalAlignment="Center"/>
            <Path x:Name="RingArc" Width="54" Height="54" Stroke="#0F766E" StrokeThickness="4" StrokeStartLineCap="Round" StrokeEndLineCap="Round"/>
            <TextBlock x:Name="RingPctText" Text="0%" FontFamily="Segoe UI" FontSize="10" FontWeight="SemiBold"
                       Foreground="#71706B" HorizontalAlignment="Center" VerticalAlignment="Center"/>
          </Grid>

          <StackPanel Grid.Column="1" VerticalAlignment="Center">
            <TextBlock x:Name="TimeText" Text="00:00"
                       FontFamily="Segoe UI"
                       Typography.NumeralAlignment="Tabular"
                       FontSize="30" FontWeight="SemiBold"
                       Foreground="#141413" Margin="0,-2,0,3"/>
            <TextBlock x:Name="MetaText" Text="Target 25m · Today 0m"
                       FontFamily="Segoe UI" FontSize="11"
                       Foreground="#71706B" Margin="1,0,0,0"/>
          </StackPanel>
        </Grid>

        <!-- Row 2: Crisp modern pill controls -->
        <Grid Grid.Row="2">
          <Grid.ColumnDefinitions>
            <ColumnDefinition Width="*"/>
            <ColumnDefinition Width="Auto"/>
          </Grid.ColumnDefinitions>

          <Button x:Name="ToggleBtn" Grid.Column="0" Style="{StaticResource PillBtn}"
                  Content="Start Focus" Background="#0F766E" BorderBrush="#0F766E" Foreground="#FFFFFF"
                  Margin="0,0,7,0"/>
          <Button x:Name="FinishBtn" Grid.Column="1" Style="{StaticResource PillBtn}"
                  Content="Finish" Width="76"
                  Background="#F2F1EC" BorderBrush="#1C141413" Foreground="#141413"
                  IsEnabled="False"/>
        </Grid>
      </Grid>
    </Border>
  </Grid>
</Window>
"@

$reader = New-Object System.Xml.XmlNodeReader $xaml
$window = [Windows.Markup.XamlReader]::Load($reader)

if (Test-Path $IconPath) {
  $window.Icon = [System.Windows.Media.Imaging.BitmapFrame]::Create([Uri]::new($IconPath))
}

# Grab named controls
$Card        = $window.FindName("Card")
$StatusDot   = $window.FindName("StatusDot")
$TaskText    = $window.FindName("TaskText")
$OpenIconBtn = $window.FindName("OpenIconBtn")
$HideIconBtn = $window.FindName("HideIconBtn")
$RingTrack   = $window.FindName("RingTrack")
$RingArc     = $window.FindName("RingArc")
$RingPctText = $window.FindName("RingPctText")
$TimeText    = $window.FindName("TimeText")
$MetaText    = $window.FindName("MetaText")
$ToggleBtn   = $window.FindName("ToggleBtn")
$FinishBtn   = $window.FindName("FinishBtn")

# Restore saved position
$savedPos = Load-WidgetPos
$workArea = [System.Windows.SystemParameters]::WorkArea
if ($savedPos -and $null -ne $savedPos.x -and $null -ne $savedPos.y) {
  $window.Left = [math]::Max($workArea.Left, [math]::Min($workArea.Right - $window.Width, [double]$savedPos.x))
  $window.Top  = [math]::Max($workArea.Top,  [math]::Min($workArea.Bottom - $window.Height, [double]$savedPos.y))
} else {
  $window.Left = $workArea.Right - $window.Width - 12
  $window.Top  = $workArea.Bottom - $window.Height - 12
}

# Theme palette (exact match to study-clock/public/styles.css)
$script:currentTheme = "light"
function Apply-Theme([string]$theme) {
  $script:currentTheme = if ($theme -eq "dark") { "dark" } else { "light" }
  if ($script:currentTheme -eq "dark") {
    $Card.Background        = ConvertFrom-Hex "#F5121215"
    $Card.BorderBrush       = ConvertFrom-Hex "#24FFFFFF"
    $TaskText.Foreground    = ConvertFrom-Hex "#9A9A93"
    $TimeText.Foreground    = ConvertFrom-Hex "#F4F4F1"
    $MetaText.Foreground    = ConvertFrom-Hex "#8B8B85"
    $OpenIconBtn.Foreground = ConvertFrom-Hex "#9A9A93"
    $HideIconBtn.Foreground = ConvertFrom-Hex "#9A9A93"
    $RingTrack.Stroke       = ConvertFrom-Hex "#26262C"
    $RingPctText.Foreground = ConvertFrom-Hex "#A1A19A"
    $FinishBtn.Background   = ConvertFrom-Hex "#1C1C21"
    $FinishBtn.BorderBrush  = ConvertFrom-Hex "#28FFFFFF"
    $FinishBtn.Foreground   = ConvertFrom-Hex "#F4F4F1"
  } else {
    $Card.Background        = ConvertFrom-Hex "#F8FFFFFF"
    $Card.BorderBrush       = ConvertFrom-Hex "#1C141413"
    $TaskText.Foreground    = ConvertFrom-Hex "#71706B"
    $TimeText.Foreground    = ConvertFrom-Hex "#141413"
    $MetaText.Foreground    = ConvertFrom-Hex "#71706B"
    $OpenIconBtn.Foreground = ConvertFrom-Hex "#71706B"
    $HideIconBtn.Foreground = ConvertFrom-Hex "#71706B"
    $RingTrack.Stroke       = ConvertFrom-Hex "#EAE8E1"
    $RingPctText.Foreground = ConvertFrom-Hex "#71706B"
    $FinishBtn.Background   = ConvertFrom-Hex "#F2F1EC"
    $FinishBtn.BorderBrush  = ConvertFrom-Hex "#1C141413"
    $FinishBtn.Foreground   = ConvertFrom-Hex "#141413"
  }
}
Apply-Theme "light"

# Draw crisp circular arc matching Study Clock ring
function Update-Ring([double]$fraction, [string]$colorHex) {
  $f = [math]::Max(0.0, [math]::Min(1.0, $fraction))
  $RingArc.Stroke = ConvertFrom-Hex $colorHex
  if ($f -le 0.002) {
    $RingArc.Data = $null
    return
  }
  if ($f -ge 0.999) { $f = 0.999 }
  $cx = 27.0; $cy = 27.0; $r = 21.0
  $startAngle = -90.0 * [math]::PI / 180.0
  $sweepAngle = ($f * 360.0) * [math]::PI / 180.0
  $endAngle = $startAngle + $sweepAngle
  $sx = $cx + $r * [math]::Cos($startAngle)
  $sy = $cy + $r * [math]::Sin($startAngle)
  $ex = $cx + $r * [math]::Cos($endAngle)
  $ey = $cy + $r * [math]::Sin($endAngle)
  $large = if ($f -gt 0.5) { 1 } else { 0 }
  $pathStr = ("M {0:F2},{1:F2} A {2:F2},{2:F2} 0 {3} 1 {4:F2},{5:F2}" -f $sx, $sy, $r, $large, $ex, $ey)
  $RingArc.Data = [System.Windows.Media.Geometry]::Parse($pathStr)
}

# Shared live state
$script:activeState = $null
$script:todayMinutes = 0
$script:dailyGoalMinutes = 240
$script:connected = $false

function Update-Ui {
  $isDark = ($script:currentTheme -eq "dark")
  $accentHex = if ($isDark) { "#2DD4BF" } else { "#0F766E" }
  $amberHex  = if ($isDark) { "#F59E0B" } else { "#B45309" }
  $mutedHex  = if ($isDark) { "#8B8B85" } else { "#71706B" }

  if (-not $script:connected) {
    $StatusDot.Fill = ConvertFrom-Hex $mutedHex
    $TaskText.Text = "Starting local engine..."
    $ToggleBtn.Content = "Start Focus"
    $ToggleBtn.IsEnabled = $false
    $FinishBtn.IsEnabled = $false
    Update-Ring 0 $accentHex
    $RingPctText.Text = "0%"
    return
  }

  $st = $script:activeState
  if (-not $st) { return }
  $ToggleBtn.IsEnabled = $true
  $elapsed = Get-CurrentMs $st
  $elapsedMin = $elapsed / 60000.0
  $targetMin = [math]::Max(1, [double]($st.targetMinutes))
  $frac = $elapsedMin / $targetMin
  $pct = [math]::Min(100, [math]::Floor($frac * 100))

  $TimeText.Text = Format-Elapsed $elapsed
  $todayTotal = [math]::Round($script:todayMinutes + $elapsedMin)
  $MetaText.Text = "Target $([int]$targetMin)m  ·  Today ${todayTotal}m"

  $name = if ($st.taskName -and $st.taskName.Trim()) { $st.taskName.Trim() } else { "Ready to focus" }
  $TaskText.Text = $name

  if ($st.status -eq "running") {
    $StatusDot.Fill = ConvertFrom-Hex $accentHex
    $ToggleBtn.Content = "Pause"
    $ToggleBtn.Background = ConvertFrom-Hex $amberHex
    $ToggleBtn.BorderBrush = ConvertFrom-Hex $amberHex
    $ToggleBtn.Foreground = ConvertFrom-Hex "#FFFFFF"
    Update-Ring $frac $accentHex
  } elseif ($st.status -eq "paused") {
    $StatusDot.Fill = ConvertFrom-Hex $amberHex
    $ToggleBtn.Content = "Resume"
    $ToggleBtn.Background = ConvertFrom-Hex $accentHex
    $ToggleBtn.BorderBrush = ConvertFrom-Hex $accentHex
    $ToggleBtn.Foreground = if ($isDark) { ConvertFrom-Hex "#09090B" } else { ConvertFrom-Hex "#FFFFFF" }
    Update-Ring $frac $amberHex
  } else {
    $StatusDot.Fill = ConvertFrom-Hex $mutedHex
    $ToggleBtn.Content = "Start Focus"
    $ToggleBtn.Background = ConvertFrom-Hex $accentHex
    $ToggleBtn.BorderBrush = ConvertFrom-Hex $accentHex
    $ToggleBtn.Foreground = if ($isDark) { ConvertFrom-Hex "#09090B" } else { ConvertFrom-Hex "#FFFFFF" }
    Update-Ring 0 $accentHex
  }

  $RingPctText.Text = "$pct%"
  $FinishBtn.IsEnabled = ($elapsed -ge 1000)
}

function Sync-FromServer {
  $todayStr = Get-LocalDateStr
  $res = Invoke-ClockApi "GET" "/api/bootstrap?localDate=$todayStr"
  if ($res -and (-not $res.locked) -and $res.active) {
    $script:activeState = $res.active
    $script:connected = $true
    if ($res.settings -and $res.settings.theme) {
      if ($res.settings.theme -ne $script:currentTheme) {
        Apply-Theme $res.settings.theme
      }
      if ($res.settings.dailyGoalMinutes) {
        $script:dailyGoalMinutes = [int]$res.settings.dailyGoalMinutes
      }
    }
    if ($res.sessions) {
      $sumMs = 0
      foreach ($s in $res.sessions) {
        if ($s.localDate -eq $todayStr) { $sumMs += [double]$s.durationMs }
      }
      $script:todayMinutes = $sumMs / 60000.0
    }
  } elseif ($res -and $res.locked) {
    $script:connected = $true
    $TaskText.Text = "Locked — click open"
  } else {
    $script:connected = $false
  }
  Update-Ui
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
    Sync-FromServer
    $tray.ShowBalloonTip(2000, "Session Saved", "Logged $([math]::Round($elapsed / 60000, 1)) min to Study Clock.", [System.Windows.Forms.ToolTipIcon]::Info)
  }
}

# Drag anywhere on the card
$Card.Add_MouseLeftButtonDown({
  param($s, $e)
  if ($e.ButtonState -eq [System.Windows.Input.MouseButtonState]::Pressed) {
    try { $window.DragMove() } catch {}
    Save-WidgetPos $window.Left $window.Top
  }
})

# Wire buttons
$ToggleBtn.Add_Click({ Invoke-ToggleTimer })
$FinishBtn.Add_Click({ Invoke-FinishSession })
$OpenIconBtn.Add_Click({ Open-MainWindow })
$HideIconBtn.Add_Click({ $window.Hide() })
$TimeText.Add_MouseLeftButtonDown({
  param($s, $e)
  if ($e.ClickCount -eq 2) { Open-MainWindow }
})

# System Tray Icon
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
  if ($window.IsVisible) { $window.Hide() } else { $window.Show(); $window.Activate() | Out-Null }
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
  $window.Close()
})

$tray.ContextMenuStrip = $menu
$tray.Add_DoubleClick({ Open-MainWindow })

# WPF DispatcherTimers (smooth UI thread updates)
$tickTimer = New-Object System.Windows.Threading.DispatcherTimer
$tickTimer.Interval = [TimeSpan]::FromMilliseconds(250)
$tickTimer.Add_Tick({ Update-Ui })

$syncTimer = New-Object System.Windows.Threading.DispatcherTimer
$syncTimer.Interval = [TimeSpan]::FromSeconds(2)
$syncTimer.Add_Tick({ Sync-FromServer })

$window.Add_Closed({
  Save-WidgetPos $window.Left $window.Top
  $tray.Visible = $false
  $tray.Dispose()
  $tickTimer.Stop()
  $syncTimer.Stop()
})

Sync-FromServer
$tickTimer.Start()
$syncTimer.Start()

if ($StartHidden) {
  $window.Hide()
  [System.Windows.Threading.Dispatcher]::Run()
} else {
  $null = $window.ShowDialog()
}

$mutex.ReleaseMutex()
$mutex.Dispose()
