' Silent launcher for Study Clock Windows Desktop App
' Starts the local Node.js server (no console window) and launches the native tray + floating widget.
Option Explicit

Dim fso, shell, scriptDir, nodeCmd, serverJs, widgetPs1, openApp
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
serverJs = fso.BuildPath(scriptDir, "server.js")
widgetPs1 = fso.BuildPath(scriptDir, "widget.ps1")

openApp = True
If WScript.Arguments.Count > 0 Then
  If LCase(WScript.Arguments(0)) = "--background" Then openApp = False
End If

' 1. Start local server hidden (returns immediately if already running)
nodeCmd = "node """ & serverJs & """"
shell.Run nodeCmd, 0, False

' 2. Give server a moment to bind on 127.0.0.1:47831
WScript.Sleep 600

' 3. Start native floating widget + system tray icon hidden
If openApp Then
  shell.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & widgetPs1 & """", 0, False
Else
  shell.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & widgetPs1 & """ -StartHidden", 0, False
End If
