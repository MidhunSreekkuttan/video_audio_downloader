Option Explicit
Dim shell, fs, folder, http, ready, attempt, command
Set shell = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
folder = fs.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = folder
ready = False
On Error Resume Next
Set http = CreateObject("MSXML2.XMLHTTP")
http.Open "GET", "http://127.0.0.1:3000", False
http.Send
If Err.Number = 0 Then ready = (http.Status = 200)
Err.Clear
If Not ready Then
  command = "node " & Chr(34) & folder & "\scripts\desktop.cjs" & Chr(34)
  shell.Run command, 0, False
  For attempt = 1 To 120
    WScript.Sleep 1000
    Err.Clear
    Set http = CreateObject("MSXML2.XMLHTTP")
    http.Open "GET", "http://127.0.0.1:3000", False
    http.Send
    If Err.Number = 0 Then
      If http.Status = 200 Then
        ready = True
        Exit For
      End If
    End If
  Next
End If
On Error GoTo 0
If ready Then
  shell.Run "http://127.0.0.1:3000", 1, False
Else
  MsgBox "Media Desk could not start. Check .media-desk.log in the project folder.", 48, "Media Desk"
End If
