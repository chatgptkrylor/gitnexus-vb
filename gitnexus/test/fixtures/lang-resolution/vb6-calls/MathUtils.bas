' Classic VB6 Module
Public Function CalculateSum(a As Integer, b As Integer) As Integer
    CalculateSum = a + b
End Function

Public Sub Main()
    Dim result As Integer
    result = CalculateSum(10, 20)
    MsgBox "Result: " & result
End Sub
