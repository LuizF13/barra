# Ponte da Barra com o Windows (um PowerShell escondido que fica aberto enquanto a Barra roda).
# Manda uma linha JSON por novidade (janelas abertas, volume, bateria, rede, tela cheia...) e
# recebe comandos, um por linha, pela entrada padrão. Veja a lista em Run-Command.
#
# SEGURANÇA DA BARRA DO WINDOWS: se o app fechar, travar ou for encerrado à força, a entrada padrão
# fecha e esta ponte devolve a barra do Windows antes de sair (além do guard.ps1, que vigia o app).
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8

Add-Type -TypeDefinition ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'shell.cs'))) -ReferencedAssemblies System.Drawing
[BarraShell.Bar]::Init()
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Networking.Connectivity.NetworkInformation, Windows.Networking.Connectivity, ContentType = WindowsRuntime]

$out = [Console]::Out
function Send([string]$type, [string]$json) { try { $out.WriteLine('{"type":"' + $type + '","data":' + $json + '}'); $out.Flush() } catch { Close-Bridge } }

# ---------- Estado ----------
$wantHidden = $false     # o app quer a barra do Windows escondida
$reserve = -1            # pixels reservados embaixo (área de trabalho); -1 = não mexe
$appPid = 0
$barHwnd = ''            # janela da Barra (para conferir se ela está mesmo na tela)
$mixerOn = $false
$last = @{}
$timers = @{}
function Due([string]$k, [int]$ms) {
  $now = [Environment]::TickCount
  if (-not $timers.ContainsKey($k) -or ($now - $timers[$k]) -ge $ms) { $timers[$k] = $now; return $true }
  return $false
}
function Changed([string]$k, [string]$v) { if ($last[$k] -eq $v) { return $false }; $last[$k] = $v; return $true }

# ---------- Ícones ocultos da bandeja ----------
# O botão "Mostrar ícones ocultos" só é encontrado com a barra do Windows visível; guardamos a
# referência antes de esconder e usamos depois (funciona mesmo com a barra escondida).
$chevron = $null
$chevronTray = 0
function Find-Chevron {
  try {
    $h = [BarraShell.Bar]::TrayHwnd()
    if ($h -eq 0) { return }
    $root = [System.Windows.Automation.AutomationElement]::FromHandle([IntPtr]$h)
    $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ClassNameProperty, 'SystemTray.NormalButton')
    $all = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $cond)
    foreach ($e in $all) {
      # O primeiro botão normal da bandeja é a setinha (o nome muda com o idioma do Windows).
      $script:chevron = $e; $script:chevronTray = $h; return
    }
  } catch {}
}
function Open-Tray {
  $ok = $false
  if ($chevron -and $chevronTray -eq [BarraShell.Bar]::TrayHwnd()) {
    try { $chevron.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke(); $ok = $true } catch {}
  }
  if (-not $ok) {
    # Plano B: mostra a barra do Windows por um instante para achar o botão.
    [BarraShell.Bar]::ShowTray(); Start-Sleep -Milliseconds 250
    Find-Chevron
    if ($wantHidden) { [BarraShell.Bar]::HideTray() }
    if ($chevron) { try { $chevron.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke() } catch {} }
  }
}

# ---------- Barra do Windows ----------
$lastTray = 0
function Keep-Tray {
  $h = [BarraShell.Bar]::TrayHwnd()
  if ($wantHidden) {
    if ($h -ne 0 -and [BarraShell.Bar]::TrayVisible()) {
      if ($h -ne $chevronTray) { Find-Chevron } # barra nova (o Explorer reiniciou): acha a setinha antes de esconder
      [BarraShell.Bar]::HideTray()
    }
    if ($reserve -ge 0) { $null = [BarraShell.Bar]::SetBottom($reserve) }
  }
  $script:lastTray = $h
}
function Restore-Tray {
  [BarraShell.Bar]::ShowTray()
  Start-Sleep -Milliseconds 60
  [BarraShell.Bar]::RestoreBottom()
}
function Close-Bridge {
  try { Restore-Tray } catch {}
  exit 0
}

# ---------- Rede ----------
function Net-State {
  try {
    $p = [Windows.Networking.Connectivity.NetworkInformation]::GetInternetConnectionProfile()
    if ($null -eq $p) { return '{"on":false}' }
    $lvl = [int]$p.GetNetworkConnectivityLevel()  # 0 nenhuma, 1 local, 2 restrita, 3 internet
    $wifi = $p.IsWlanConnectionProfile
    $bars = 0
    if ($wifi) { try { $b = $p.GetSignalBars(); if ($b -ne $null) { $bars = [int]$b } } catch {} }
    $name = $p.ProfileName
    if ($wifi) { try { $ssid = $p.WlanConnectionProfileDetails.GetConnectedSsid(); if ($ssid) { $name = $ssid } } catch {} }
    return '{"on":true,"lvl":' + $lvl + ',"wifi":' + $(if ($wifi) { 'true' } else { 'false' }) + ',"bars":' + $bars + ',"name":' + [BarraShell.Bar]::Q($name) + '}'
  } catch { return '{"on":false}' }
}

# ---------- Comandos ----------
function Run-Command([string]$line) {
  $p = $line.Trim() -split ' ', 3
  $c = $p[0]
  $a = if ($p.Count -gt 1) { $p[1] } else { '' }
  $b = if ($p.Count -gt 2) { $p[2] } else { '' }
  switch ($c) {
    'own' { [BarraShell.Bar]::SetOwn($a); $script:barHwnd = ($a -split ',')[0]; $last['bar'] = ''; if ($b -match '^\d+$') { $script:appPid = [int64]$b } }
    'hide' {
      if ($a -eq '1') {
        if (-not $wantHidden) { Find-Chevron }
        $script:wantHidden = $true
        Keep-Tray
      } else {
        $script:wantHidden = $false
        Restore-Tray
      }
      Send 'tray' $(if ($wantHidden) { 'true' } else { 'false' })
    }
    'reserve' { if ($a -match '^-?\d+$') { $script:reserve = [int]$a; if ($wantHidden -and $reserve -ge 0) { $null = [BarraShell.Bar]::SetBottom($reserve) } } }
    'act' { if ($a -match '^\d+$') { $null = [BarraShell.Bar]::Activate([int64]$a); $last.win = '' } }
    'min' { if ($a -match '^\d+$') { [BarraShell.Bar]::Minimize([int64]$a); $last.win = '' } }
    'close' { if ($a -match '^\d+$') { [BarraShell.Bar]::Close([int64]$a) } }
    'keys' { if ($a -match '^[a-z0-9+]+$') { [BarraShell.Bar]::Keys($a) } }
    'tray' { Open-Tray }
    'vol' { if ($a -match '^\d+$') { [BarraShell.Bar]::SetVolume([int]$a); $last.vol = '' } }
    'mute' { [BarraShell.Bar]::SetMute($a -eq '1'); $last.vol = '' }
    'appvol' { if ($a -match '^\d+$' -and $b -match '^\d+$') { [BarraShell.Bar]::SetAppVolume([uint32]$a, [int]$b, -1); $last.mix = '' } }
    'appmute' { if ($a -match '^\d+$') { [BarraShell.Bar]::SetAppVolume([uint32]$a, -1, $(if ($b -eq '1') { 1 } else { 0 })); $last.mix = '' } }
    'mixer' { $script:mixerOn = ($a -eq '1'); $last.mix = '' }
    'bin' { Send 'bin' ([BarraShell.Bar]::RecycleBin()) }
    'binempty' { [BarraShell.Bar]::EmptyRecycleBin(); Send 'bin' ([BarraShell.Bar]::RecycleBin()) }
    'icon' {
      # icon <id> <alvo em base64 UTF-8>
      try {
        $target = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b))
        $png = [BarraShell.Bar]::Icon($target, 96)
        Send 'icon' ('{"id":' + [BarraShell.Bar]::Q($a) + ',"png":' + [BarraShell.Bar]::Q($png) + '}')
      } catch { Send 'icon' ('{"id":' + [BarraShell.Bar]::Q($a) + ',"png":""}') }
    }
    'refresh' { $last.Clear() }
  }
}

# Entrada padrão lida sem travar o laço: a leitura assíncrona serve também de "espera".
$stdin = [Console]::OpenStandardInput()
$buf = New-Object byte[] 16384
$pending = ''
$readTask = $stdin.ReadAsync($buf, 0, $buf.Length)
Send 'ready' 'true'

while ($true) {
  try {
    if (Due 'win' 200) { $w = [BarraShell.Bar]::Windows(); if (Changed 'win' $w) { Send 'windows' $w } }
    if (Due 'tray' 400) { Keep-Tray }
    # A janela da Barra está mesmo na tela? O app só esconde a barra do Windows com ela à vista.
    if ($barHwnd -and (Due 'bar' 500)) { $bs = [BarraShell.Bar]::BarState($barHwnd); if (Changed 'bar' $bs) { Send 'bar' $bs } }
    if (Due 'fs' 400) { $f = if ([BarraShell.Bar]::Fullscreen()) { 'true' } else { 'false' }; if (Changed 'fs' $f) { Send 'fs' $f } }
    if (Due 'vol' 300) { $v = [BarraShell.Bar]::Volume(); if (Changed 'vol' $v) { Send 'volume' $v } }
    if ($mixerOn -and (Due 'mix' 150)) { $m = [BarraShell.Bar]::Mixer($appPid); if (Changed 'mix' $m) { Send 'mixer' $m } }
    if (Due 'pow' 5000) { $pw = [BarraShell.Bar]::Power(); if (Changed 'pow' $pw) { Send 'power' $pw } }
    if (Due 'net' 3000) { $n = Net-State; if (Changed 'net' $n) { Send 'net' $n } }
    if (Due 'bin' 10000) { $r = [BarraShell.Bar]::RecycleBin(); if (Changed 'bin' $r) { Send 'bin' $r } }
    if (Due 'wall' 4000) { $wp = [BarraShell.Bar]::Wallpaper(); if (Changed 'wall' $wp) { Send 'wall' $wp } }
    if (Due 'work' 2000) { $wk = [BarraShell.Bar]::Work(); if (Changed 'work' $wk) { Send 'work' $wk } }
  } catch {}

  # Espera até 100 ms por um comando. Se a ligação com o app quebrar (ele caiu ou foi
  # encerrado à força), devolve a barra do Windows e sai.
  $got = $false
  try { $got = $readTask.Wait(100); if ($got) { $n = $readTask.Result } } catch { Close-Bridge }
  if ($got) {
    if ($n -le 0) { Close-Bridge }   # o app fechou (ou caiu): devolve a barra do Windows e sai
    $pending += [Text.Encoding]::UTF8.GetString($buf, 0, $n)
    $readTask = $stdin.ReadAsync($buf, 0, $buf.Length)
    while ($pending.Contains("`n")) {
      $i = $pending.IndexOf("`n")
      $line = $pending.Substring(0, $i).Trim()
      $pending = $pending.Substring($i + 1)
      if ($line) { try { Run-Command $line } catch {} }
    }
  }
}
