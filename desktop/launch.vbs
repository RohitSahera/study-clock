' Silent launcher for Study Clock Windows Desktop App
' 1. Starts the local Node.js engine silently (returns immediately if already running).
' 2. Opens the full Study Clock standalone desktop window (zero browser tabs/URL bar).
' 3. Starts the WPF floating mini timer + Windows system tray icon in the background.
Option Explicit

Dim fso, shell, scriptDir, serverJs, widgetPs1, url, backgroundOnly, browserPath, candidates, c
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
serverJs = fso.BuildPath(scriptDir, "server.js")
widgetPs1 = fso.BuildPath(scriptDir, "widget.ps1")
url = "http://127.0.0.1:47831/"

backgroundOnly = False
If WScript.Arguments.Count > 0 Then
  If LCase(WScript.Arguments(0)) = "--background" Then backgroundOnly = True
End If

' 1. Start local engine hidden
shell.Run "node """ & serverJs & """", 0, False
WScript.Sleep 650

' 2. Start system tray + WPF floating timer widget
If backgroundOnly Then
  shell.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -STA -File """ & widgetPs1 & """ -StartHidden", 0, False
Else
  shell.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -STA -File """ & widgetPs1 & """ -StartHidden", 0, False

  ' 3. Open the full gorgeous Study Clock standalone desktop app window
  browserPath = ""
  candidates = Array( _
    shell.ExpandEnvironmentStrings("%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"), _
    shell.ExpandEnvironmentStrings("%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"), _
    shell.ExpandEnvironmentStrings("%ProgramFiles%\Google\Chrome\Application\chrome.exe"), _
    shell.ExpandEnvironmentStrings("%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe") _
  )
  For Each c In candidates
    If fso.FileExists(c) Then
      browserPath = c
      Exit For
    End If
  Next

  If browserPath <> "" Then
    shell.Run """" & browserPath & """ --app=" & url & " --window-size=1220,820", 1, False
  Else
    shell.Run url, 1, False
  End If
End If
