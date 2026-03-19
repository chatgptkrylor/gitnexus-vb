Imports VbCallProj.Utils.StringHelper

Namespace VbCallProj.Services
    Public Class UserService
        Public Function GetUserName(id As Integer) As String
            Return FormatName("User " & id.ToString())
        End Function
    End Class
End Namespace
