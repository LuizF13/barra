; Ao desinstalar: tira a Barra da inicialização do Windows e garante que a barra do Windows volte.
!macro customUnInstall
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "app.leve.barra"
  nsExec::Exec 'powershell.exe -NoProfile -WindowStyle Hidden -Command "Add-Type -Name W -Namespace B -MemberDefinition ''[DllImport(\"user32.dll\")] public static extern System.IntPtr FindWindow(string c, string n); [DllImport(\"user32.dll\")] public static extern bool ShowWindow(System.IntPtr h, int c);''; [B.W]::ShowWindow([B.W]::FindWindow(''Shell_TrayWnd'', $null), 5)"'
!macroend
