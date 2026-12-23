Option Explicit

Dim shell, fso, root, exe, entry
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = root
exe = root & "\dist\win-unpacked\Glass.exe"

If Not fso.FileExists(exe) And fso.FolderExists(root & "\dist") Then
    For Each entry In fso.GetFolder(root & "\dist").Files
        If LCase(Left(entry.Name, 6)) = "glass-" And LCase(Right(entry.Name, 13)) = "-portable.exe" Then
            exe = entry.Path
            Exit For
        End If
    Next
End If

If fso.FileExists(exe) Then
    shell.Run """" & exe & """ --background", 1, False
Else
    MsgBox "Build Glass with npm run build:win or run the downloaded Portable.exe directly.", 48, "Glass"
End If
