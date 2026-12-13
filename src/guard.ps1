# Guarda da Barra: fica de olho no app e, se ele sumir sem devolver a barra do Windows
# (travou, foi encerrado à força pelo Gerenciador de Tarefas...), devolve na hora.
# Roda separado do app (não é "filho" dele), para não ser encerrado junto.
param([int]$AppPid)
$ErrorActionPreference = 'SilentlyContinue'
$flag = $env:BARRA_FLAG
Add-Type -TypeDefinition ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'shell.cs'))) -ReferencedAssemblies System.Drawing
[BarraShell.Bar]::Init()
try { (Get-Process -Id $AppPid -ErrorAction Stop).WaitForExit() } catch {}
Start-Sleep -Milliseconds 400
# O arquivo-marca existe enquanto a barra do Windows está escondida pela Barra.
if ($flag -and (Test-Path -LiteralPath $flag)) {
  # Repete por uns segundos: se a ponte ainda estiver fechando, ela não esconde de novo depois.
  for ($i = 0; $i -lt 8; $i++) {
    [BarraShell.Bar]::ShowTray()
    if ($i -eq 0) { Start-Sleep -Milliseconds 100; [BarraShell.Bar]::RestoreBottom() }
    Start-Sleep -Milliseconds 400
  }
  [BarraShell.Bar]::RestoreBottom()
  Remove-Item -LiteralPath $flag -Force
}
