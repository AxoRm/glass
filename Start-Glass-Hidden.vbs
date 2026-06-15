Option Explicit

Dim shell
Dim fso
Dim repoPath
Dim command
Dim portableExe
Dim unpackedExe
Dim unpackedElectronExe
Dim unpackedResourcesPath
Dim localElectronExe
Dim npmCmd
Dim logPath
Dim runtimeLogPath
Dim cmdExe

Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

On Error Resume Next
shell.Environment("PROCESS").Remove "ELECTRON_RUN_AS_NODE"
On Error Goto 0

repoPath = fso.GetParentFolderName(WScript.ScriptFullName)
portableExe = repoPath & "\dist\Glass Portable.exe"
unpackedExe = repoPath & "\dist\win-unpacked\Glass.exe"
unpackedElectronExe = repoPath & "\dist\win-unpacked\electron.exe"
unpackedResourcesPath = repoPath & "\dist\win-unpacked\resources"
localElectronExe = repoPath & "\node_modules\electron\dist\electron.exe"
logPath = repoPath & "\start-glass.log"
runtimeLogPath = repoPath & "\start-glass-runtime-" & SafeTimestamp() & ".log"
cmdExe = shell.ExpandEnvironmentStrings("%ComSpec%")

Sub AppendLog(message)
    On Error Resume Next
    Dim logFile
    Set logFile = fso.OpenTextFile(logPath, 8, True)
    logFile.WriteLine Now & " - " & message
    logFile.Close
    On Error Goto 0
End Sub

Function Quote(value)
    Quote = """" & value & """"
End Function

Function SafeTimestamp()
    Dim stamp
    stamp = Year(Now) & Right("0" & Month(Now), 2) & Right("0" & Day(Now), 2)
    stamp = stamp & "-" & Right("0" & Hour(Now), 2) & Right("0" & Minute(Now), 2) & Right("0" & Second(Now), 2)
    stamp = stamp & "-" & Replace(Replace(CStr(Timer), ".", ""), ",", "")
    SafeTimestamp = stamp
End Function

Function BuildLoggedCommand(innerCommand)
    BuildLoggedCommand = Quote(cmdExe) & " /d /c " & Quote(innerCommand & " >> " & Quote(runtimeLogPath) & " 2>&1")
End Function

Function ResolveNpmCmd()
    Dim candidates
    Dim i
    candidates = Array( _
        shell.ExpandEnvironmentStrings("%ProgramFiles%") & "\nodejs\npm.cmd", _
        shell.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\nodejs\npm.cmd", _
        shell.ExpandEnvironmentStrings("%AppData%") & "\npm\npm.cmd" _
    )

    For i = 0 To UBound(candidates)
        If fso.FileExists(candidates(i)) Then
            ResolveNpmCmd = """" & candidates(i) & """"
            Exit Function
        End If
    Next

    ResolveNpmCmd = "npm"
End Function

AppendLog("Launcher started.")

If fso.FileExists(portableExe) Then
    command = BuildLoggedCommand("cd /d " & Quote(repoPath) & " && set " & Quote("GLASS_DEVTOOLS=0") & " && " & Quote(portableExe))
    AppendLog("Using portable exe: " & portableExe)
ElseIf fso.FileExists(unpackedExe) Then
    command = BuildLoggedCommand("cd /d " & Quote(repoPath) & " && set " & Quote("GLASS_DEVTOOLS=0") & " && " & Quote(unpackedExe))
    AppendLog("Using unpacked exe: " & unpackedExe)
ElseIf fso.FileExists(unpackedElectronExe) And fso.FolderExists(unpackedResourcesPath) Then
    command = BuildLoggedCommand("cd /d " & Quote(repoPath) & " && set " & Quote("GLASS_DEVTOOLS=0") & " && " & Quote(unpackedElectronExe))
    AppendLog("Using unpacked electron exe: " & unpackedElectronExe)
ElseIf fso.FileExists(localElectronExe) Then
    command = BuildLoggedCommand("cd /d " & Quote(repoPath) & " && set " & Quote("ELECTRON_RUN_AS_NODE=") & " && set " & Quote("GLASS_DEVTOOLS=0") & " && " & Quote(localElectronExe) & " .")
    AppendLog("Using local electron binary: " & localElectronExe)
Else
    npmCmd = ResolveNpmCmd()
    command = BuildLoggedCommand("cd /d " & Quote(repoPath) & " && set " & Quote("ELECTRON_RUN_AS_NODE=") & " && set " & Quote("GLASS_DEVTOOLS=0") & " && call " & npmCmd & " start")
    AppendLog("Using source mode via npm start.")
End If

' Run hidden, do not block this script.
AppendLog("Runtime log: " & runtimeLogPath)
AppendLog("Executing command: " & command)
shell.Run command, 0, False
