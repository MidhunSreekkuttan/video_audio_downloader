Option Explicit
Dim fs, folder, marker
Set fs = CreateObject("Scripting.FileSystemObject")
folder = fs.GetParentFolderName(WScript.ScriptFullName)
Set marker = fs.CreateTextFile(folder & "\.media-desk-stop", True)
marker.Close
