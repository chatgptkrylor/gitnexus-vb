' VBScript Example
Option Explicit

Dim objFSO
Set objFSO = CreateObject("Scripting.FileSystemObject")

Sub ProcessFile(filePath)
    Dim file
    Set file = objFSO.OpenTextFile(filePath, 1)
    Dim content
    content = file.ReadAll()
    file.Close()
    
    WScript.Echo "File content length: " & Len(content)
End Sub

Function GetFileExtension(fileName)
    Dim pos
    pos = InStrRev(fileName, ".")
    If pos > 0 Then
        GetFileExtension = Mid(fileName, pos + 1)
    Else
        GetFileExtension = ""
    End If
End Function

' Main execution
Dim ext
ext = GetFileExtension("test.txt")
WScript.Echo "Extension: " & ext
