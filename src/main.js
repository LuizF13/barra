const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, shell, dialog, systemPreferences, powerMonitor } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const store = require('./store');
const apps = require('./apps');
const wall = require('./wall');
const media = require('./media');
const weather = require('./weather');
const { Bridge, unpacked } = require('./bridge');

const ROOT = path.join(__dirname, '..');
const POP = 480;        // espaço acima da barra para os painéis (calendário, volume, mídia...)
const DEV = !app.isPackaged;

let barWin = null;
let settingsWin = null;
let tray = null;
let updater = null;
let updateState = { state: 'idle' };
let barReady = false;
let quitting = false;
let restored = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // Abrir o app de novo (atalho, menu Iniciar) mostra as configurações.
  // Abrir de novo mostra as configurações; "Barra.exe --quit" fecha a Barra (devolvendo a barra do Windows).
  app.on('second-instance', (e, argv) => { if (argv.includes('--quit')) app.quit(); else openSettings(); });
}
app.setAppUserModelId('app.leve.barra');

const config = () => store.config();
const FLAG = () => path.join(app.getPath('userData'), 'barra-do-windows-escondida.txt');

// =====================================================================
// Segurança: a barra do Windows SEMPRE volta.
//  1) Ao sair pelo menu, a Barra devolve e só então fecha.
//  2) Se o app cair ou for encerrado à força, a ponte (shell.ps1) perde a entrada e devolve.
//  3) O guarda (guard.ps1), separado do app, vigia o processo e devolve se as duas falharem.
//  4) Ao abrir de novo, a marca de "escondida" de uma vez anterior é resolvida na hora.
// =====================================================================
function writeFlag() { try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(FLAG(), String(Date.now())); } catch { /* sem permissão */ } }
function clearFlag() { try { fs.unlinkSync(FLAG()); } catch { /* já não existe */ } }
function startGuard() {
  // Um PowerShell intermediário abre o guarda e sai: assim o guarda não fica "pendurado" no app
  // e não é encerrado junto quando alguém fecha o app à força.
  const guard = unpacked('guard.ps1');
  const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command',
    "Start-Process -WindowStyle Hidden -FilePath powershell.exe -ArgumentList ('-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File \"' + $env:BARRA_GUARD + '\" ' + $env:BARRA_PID)"],
  // (sem "detached": com ele o PowerShell intermediário nem chega a rodar.)
  { windowsHide: true, stdio: 'ignore', env: { ...process.env, BARRA_GUARD: guard, BARRA_PID: String(process.pid), BARRA_FLAG: FLAG() } });
  p.on('error', () => {});
  p.unref();
}

// ---------- Ponte com o Windows ----------
const sh = new Bridge('shell.ps1');
const state = {
  windows: { fg: '0', list: [] },
  volume: { ok: false },
  mixer: [],
  power: { has: false },
  net: { on: false },
  bin: { n: 0, size: 0 },
  fs: false,
  trayHidden: false
};

function sendBar(ch, data) { if (barWin && !barWin.isDestroyed()) barWin.webContents.send(ch, data); }
function sendSettings(ch, data) { if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send(ch, data); }
function broadcast(ch, data) { sendBar(ch, data); sendSettings(ch, data); }

function hwndOf(win) {
  try { const b = win.getNativeWindowHandle(); return (b.length >= 8 ? b.readBigUInt64LE(0) : BigInt(b.readUInt32LE(0))).toString(); } catch { return null; }
}

sh.on('ready', () => {
  const h = barWin && !barWin.isDestroyed() ? hwndOf(barWin) : null;
  if (h) sh.send(`own ${h} ${process.pid}`);
  vis.bar = null;          // a ponte (re)começou: espera ela conferir a janela de novo
  sentHide = null;
  applyTaskbar(true);
  if (mixerOn) sh.send('mixer 1');
});
sh.on('windows', (w) => { state.windows = w && Array.isArray(w.list) ? w : { fg: '0', list: [] }; pushApps(); });
sh.on('volume', (v) => { state.volume = v; sendBar('volume', v); });
sh.on('mixer', (m) => { state.mixer = Array.isArray(m) ? m : (m ? [m] : []); sendBar('mixer', state.mixer); });
sh.on('power', (p) => { state.power = p; sendBar('power', p); });
sh.on('net', (n) => { state.net = n; sendBar('net', n); });
sh.on('bin', (b) => { state.bin = b; sendBar('bin', b); });
sh.on('wall', (w) => { wall.setInfo(w); pushWall(); });
sh.on('work', () => {});
sh.on('tray', (hidden) => {
  state.trayHidden = !!hidden;
  // A marca segue o último estado confirmado pela ponte (as respostas chegam na ordem dos pedidos).
  if (hidden) writeFlag(); else clearFlag();
  broadcast('trayState', state.trayHidden);
});
sh.on('fs', (on) => { state.fs = !!on; applyFullscreen(); });
sh.on('icon', (r) => {
  if (!r || typeof r.id !== 'string') return;
  const w = iconWait.get(r.id);
  if (!w) return;
  iconWait.delete(r.id);
  const url = r.png ? 'data:image/png;base64,' + r.png : null;
  iconCache.set(w.target, url);
  for (const fn of w.fns) fn(url);
});

// ---------- Diário (para entender problemas depois): userData\barra-log.txt ----------
function log(msg) {
  try {
    const f = path.join(app.getPath('userData'), 'barra-log.txt');
    try { if (fs.statSync(f).size > 300000) fs.renameSync(f, f + '.old'); } catch { /* ainda não existe */ }
    fs.appendFileSync(f, `${new Date().toISOString()} ${msg}\n`);
  } catch { /* sem permissão */ }
}

// =====================================================================
// A barra do Windows só fica escondida enquanto a Barra está MESMO na tela:
//  - a ponte confere a janela a cada meio segundo (visível, não escondida pelo Windows, na área
//    de trabalho virtual atual e dentro do monitor) e manda o evento 'bar';
//  - a página manda um sinal de vida por segundo, depois de desenhar um quadro com os itens.
// Se qualquer um falhar, a barra do Windows volta na hora e a Barra tenta se recuperar.
// =====================================================================
const vis = { bar: null, painted: false, aliveAt: 0 };
let sentHide = null;     // último pedido mandado à ponte (true = esconder)
function barShown() { return !!(vis.bar && vis.bar.ok && vis.painted && Date.now() - vis.aliveAt < 4000); }
function isAway() { const c = config(); return c.hideFullscreen && state.fs; }

// Esconde (ou devolve) a barra do Windows conforme a configuração e o estado da Barra.
function applyTaskbar(force) {
  const cfg = config();
  // BARRA_NOHIDE (só no modo de teste): mostra a barra nova sem esconder a do Windows.
  // Em jogos e vídeos em tela cheia a Barra some e a do Windows volta (fica por baixo do jogo).
  const want = cfg.enabled && barReady && !isAway() && barShown() && !(DEV && process.env.BARRA_NOHIDE);
  if (want) {
    if (force || sentHide !== true) {
      writeFlag();
      sh.send('reserve ' + reservePx());
      sh.send('hide 1');
      sentHide = true;
    }
  } else if (force || state.trayHidden || sentHide !== false) {
    if (sentHide === true) log(`devolvendo a barra do Windows: ${!cfg.enabled ? 'desligada' : isAway() ? 'tela cheia' : 'Barra fora da tela (' + whyHidden() + ')'}`);
    sh.send('hide 0');
    sentHide = false;
  }
}
function whyHidden() {
  if (!vis.bar) return 'sem notícia da janela';
  if (!vis.bar.ok) return vis.bar.why || 'janela';
  if (!vis.painted) return 'página não desenhou';
  if (Date.now() - vis.aliveAt >= 4000) return 'página sem sinal de vida';
  return '';
}

// Tenta trazer a Barra de volta (a barra do Windows já foi devolvida antes disto).
let lastRecover = 0;
function recoverBar() {
  const cfg = config();
  if (!cfg.enabled || !barReady || isAway() || quitting) return;
  if (barShown()) return;
  if (!vis.bar) return;    // a ponte ainda não conferiu a janela (acabou de abrir)
  if (Date.now() - lastRecover < 3000) return;
  lastRecover = Date.now();
  const why = whyHidden();
  log('recuperando a Barra: ' + why);
  if (!barWin || barWin.isDestroyed()) { barReady = false; createBar(); return; }
  const wc = barWin.webContents;
  if (wc.isCrashed() || Date.now() - vis.aliveAt > 10000) { vis.painted = false; wc.reload(); return; }
  if (vis.bar && !vis.bar.ok) {
    // Em outra área de trabalho virtual ou escondida: esconder e mostrar traz para a área atual.
    if (vis.bar.cur === 0 || vis.bar.cloaked) barWin.hide();
    placeBar();
    barWin.showInactive();
    barWin.setAlwaysOnTop(true, 'screen-saver');
    applyIgnore(true);
  }
  wc.invalidate();
}
setInterval(() => {
  if (!barReady || quitting) return;
  applyTaskbar();
  if (!barShown()) recoverBar();
}, 1000);

sh.on('bar', (b) => {
  const was = vis.bar && vis.bar.ok;
  vis.bar = b && typeof b === 'object' ? b : null;
  if (was && !(vis.bar && vis.bar.ok)) log('a janela da Barra saiu da tela: ' + (vis.bar ? vis.bar.why : '?'));
  applyTaskbar();
  if (!barShown()) recoverBar();
});
ipcMain.on('bar:alive', (e, painted) => {
  if (!barWin || barWin.isDestroyed() || e.sender !== barWin.webContents) return;
  vis.painted = !!painted;
  vis.aliveAt = Date.now();
  applyTaskbar();
});
function barSpace() { const c = config(); return c.mode === 'dock' ? c.height + c.gap : c.height; }
function reservePx() { const d = screen.getPrimaryDisplay(); return Math.round(barSpace() * (d.scaleFactor || 1)); }

// ---------- Apps (fixados + janelas abertas) ----------
let lastApps = '';
function pushApps(force) {
  const groups = apps.group(config().pinned || [], state.windows.list, state.windows.fg);
  const json = JSON.stringify(groups);
  if (!force && json === lastApps) return;
  lastApps = json;
  sendBar('apps', groups);
}

// Ícones dos apps: pedidos à ponte (que lê o ícone em alta resolução) e guardados na memória.
const iconCache = new Map();   // alvo -> data URL (ou null)
const iconWait = new Map();    // id do pedido -> { target, fns }
let iconSeq = 0;
function getIcon(target) {
  if (typeof target !== 'string' || !target) return Promise.resolve(null);
  if (iconCache.has(target)) return Promise.resolve(iconCache.get(target));
  for (const w of iconWait.values()) if (w.target === target) return new Promise((resolve) => w.fns.push(resolve));
  return new Promise((resolve) => {
    const id = 'i' + (++iconSeq);
    iconWait.set(id, { target, fns: [resolve] });
    if (!sh.send(`icon ${id} ${Buffer.from(target, 'utf8').toString('base64')}`)) { iconWait.delete(id); resolve(null); return; }
    setTimeout(() => { const w = iconWait.get(id); if (w) { iconWait.delete(id); w.fns.forEach((fn) => fn(null)); } }, 8000);
  });
}

// ---------- Papel de parede ----------
let lastWall = null;
function pushWall(force) {
  if (!barWin || barWin.isDestroyed()) return;
  const d = screen.getPrimaryDisplay();
  const w = wall.build(d, barWin.getBounds().height, force);
  if (w) { lastWall = w; sendBar('wall', w); }
}
setInterval(() => pushWall(false), 5000);

function accent() {
  try { const a = systemPreferences.getAccentColor(); if (/^[0-9a-f]{6}/i.test(a)) return '#' + a.slice(0, 6); } catch { /* sem cor */ }
  return '#3b82f6';
}

// ---------- Janela da barra ----------
function barBounds() {
  const d = screen.getPrimaryDisplay();
  const h = barSpace() + POP;
  return { x: d.bounds.x, y: d.bounds.y + d.bounds.height - h, width: d.bounds.width, height: h };
}

function createBar() {
  barWin = new BrowserWindow({
    ...barBounds(),
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    // 'toolbar' = janela de ferramenta do Windows: aparece em TODAS as áreas de trabalho virtuais
    // (sem isso, ao trocar de área a Barra sumia e a pessoa ficava sem barra nenhuma).
    type: 'toolbar',
    hasShadow: false,
    focusable: false,          // clicar na barra não rouba o foco do app que você está usando
    alwaysOnTop: true,
    title: 'Barra',
    icon: path.join(ROOT, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false
    }
  });
  barWin.setAlwaysOnTop(true, 'screen-saver');
  barWin.removeMenu();
  barWin.setIgnoreMouseEvents(true, { forward: true });
  barWin.loadFile(path.join(ROOT, 'renderer', 'bar.html'));
  barWin.webContents.on('did-finish-load', () => {
    sendBar('config', fullConfig());
    sendBar('accent', accent());
    pushWall(true);
    pushApps(true);
    for (const k of ['volume', 'power', 'net', 'bin']) sendBar(k, state[k]);
    const m = media.last();
    if (m) sendBar('media:state', m);
    for (const a of media.arts()) sendBar('media:art', a);
    if (weatherState) sendBar('weather', weatherState);
    setTimeout(() => {
      if (!barWin || barWin.isDestroyed()) return;
      if (config().enabled) { barWin.showInactive(); applyIgnore(true); }
      barReady = true;
      const h = hwndOf(barWin);
      if (h) sh.send(`own ${h} ${process.pid}`);
      // Só esconde a barra do Windows depois que a nova já está na tela.
      setTimeout(() => applyTaskbar(), 250);
    }, 150);
  });
  // Página caiu ou travou: a barra do Windows volta na hora e a página recarrega.
  barWin.webContents.on('did-start-loading', () => { vis.painted = false; });
  barWin.webContents.on('render-process-gone', (_e, d) => {
    log('a página da Barra caiu: ' + (d && d.reason));
    vis.painted = false; applyTaskbar();
    setTimeout(() => { if (barWin && !barWin.isDestroyed()) barWin.webContents.reload(); }, 1000);
  });
  barWin.on('unresponsive', () => { log('a página da Barra travou'); vis.painted = false; applyTaskbar(); });
  barWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  barWin.webContents.on('will-navigate', (e) => e.preventDefault());
  barWin.on('close', (e) => { if (!quitting) e.preventDefault(); });
  if (DEV && process.env.BARRA_DEBUG) barWin.webContents.on('console-message', (e) => fs.appendFileSync(process.env.BARRA_DEBUG, `[${e.level}] ${e.message} (${e.sourceId}:${e.lineNumber})\n`));
  barWin.on('blur', () => sendBar('bar:blur'));
  // Desligar o PC ou sair da conta do Windows: devolve a barra na hora.
  barWin.on('session-end', () => { sh.send('hide 0'); });

  // Só para testes de desenvolvimento: BARRA_SHOT=arquivo.png tira um print da barra.
  if (DEV && process.env.BARRA_SHOT) {
    barWin.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        if (process.env.BARRA_JS) await barWin.webContents.executeJavaScript(process.env.BARRA_JS).catch(() => {});
        setTimeout(async () => {
          fs.writeFileSync(process.env.BARRA_SHOT, (await barWin.webContents.capturePage()).toPNG());
          if (!process.env.BARRA_KEEP) app.quit();
        }, Number(process.env.BARRA_WAIT || 1500));
      }, 2500);
    });
  }
}

function placeBar() {
  if (!barWin || barWin.isDestroyed()) return;
  barWin.setBounds(barBounds());
  if (barReady && config().enabled) sh.send('reserve ' + reservePx());
  pushWall(true);
}

function fullConfig() {
  return { ...config(), autoStart: autoStartOn(), packaged: app.isPackaged, version: app.getVersion(), trayHidden: state.trayHidden };
}

// Jogo ou vídeo em tela cheia: a barra some (como a do Windows) e volta depois.
let fsTimer = null;
function applyFullscreen() {
  if (!barWin || barWin.isDestroyed() || !barReady) return;
  const cfg = config();
  const away = cfg.enabled && cfg.hideFullscreen && state.fs;
  clearTimeout(fsTimer);
  applyTaskbar();
  if (away) {
    sendBar('away', true);
    fsTimer = setTimeout(() => { if (barWin.isVisible()) barWin.hide(); }, 300);
  } else if (cfg.enabled) {
    if (!barWin.isVisible()) { barWin.showInactive(); applyIgnore(true); }
    sendBar('away', false);
  }
}

// Ligar/desligar a Barra (desligada = volta a barra do Windows; o app fica no ícone perto do relógio).
function setEnabled(on) {
  store.setConfig({ enabled: !!on });
  if (on) {
    if (barWin && !barWin.isDestroyed()) { barWin.showInactive(); applyIgnore(true); sendBar('away', false); }
    applyTaskbar();
  } else {
    applyTaskbar(true);
    if (barWin && !barWin.isDestroyed()) barWin.hide();
  }
  broadcast('config', fullConfig());
  refreshTrayMenu();
}

// ---------- Clique atravessa fora da barra ----------
let hitRects = [];
let ignoring = true;
ipcMain.on('bar:hit', (_e, rects) => { if (Array.isArray(rects)) { hitRects = rects; hitTest(); } });
function hitTest() {
  if (!barWin || barWin.isDestroyed() || !barWin.isVisible()) return;
  const p = screen.getCursorScreenPoint();
  const b = barWin.getBounds();
  const x = p.x - b.x, y = p.y - b.y;
  const inside = hitRects.some((r) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height);
  if (inside === !ignoring) return;
  applyIgnore(!inside);
}
function applyIgnore(on) {
  ignoring = on;
  if (barWin && !barWin.isDestroyed()) barWin.setIgnoreMouseEvents(on, { forward: true });
}
setInterval(hitTest, 33);

// Painel aberto (calendário, volume...): a barra pega o foco para saber quando você clica fora.
ipcMain.on('bar:focus', (_e, on) => {
  if (!barWin || barWin.isDestroyed()) return;
  if (on) { barWin.setFocusable(true); barWin.focus(); }
  else { barWin.setFocusable(false); }
});

// ---------- Configurações ----------
// Traz a janela para a frente de verdade: o Windows não deixa um app em segundo plano roubar
// o foco, então a ponte usa o mesmo truque de quando você clica num app da barra.
function bringFront(win) {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.moveTop();
  win.focus();
  const h = hwndOf(win);
  if (h) sh.send('act ' + h);
}
function openSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) { bringFront(settingsWin); return; }
  settingsWin = new BrowserWindow({
    width: 680,
    height: 820,
    minWidth: 560,
    minHeight: 560,
    show: false,
    titleBarStyle: 'hidden',
    backgroundMaterial: 'acrylic',
    backgroundColor: '#00000000',
    title: 'Barra — Configurações',
    icon: path.join(ROOT, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  settingsWin.removeMenu();
  settingsWin.loadFile(path.join(ROOT, 'renderer', 'settings.html'));
  settingsWin.once('ready-to-show', () => bringFront(settingsWin));
  settingsWin.webContents.on('did-finish-load', () => sendSettings('accent', accent()));
  if (DEV && process.env.BARRA_DEBUG) settingsWin.webContents.on('console-message', (e) => fs.appendFileSync(process.env.BARRA_DEBUG, `[config ${e.level}] ${e.message} (${e.sourceId}:${e.lineNumber})\n`));
  settingsWin.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  settingsWin.webContents.on('will-navigate', (e) => e.preventDefault());
  settingsWin.on('closed', () => { settingsWin = null; });
  if (DEV && process.env.BARRA_SETTINGS_SHOT) {
    settingsWin.webContents.once('did-finish-load', () => setTimeout(async () => {
      if (process.env.BARRA_SETTINGS_JS) await settingsWin.webContents.executeJavaScript(process.env.BARRA_SETTINGS_JS).catch(() => {});
      setTimeout(async () => fs.writeFileSync(process.env.BARRA_SETTINGS_SHOT, (await settingsWin.capturePage()).toPNG()), 900);
    }, 2500));
  }
}

// ---------- Ícone perto do relógio (fica na bandeja da Barra e também na do Windows) ----------
function trayMenu() {
  const on = config().enabled;
  return Menu.buildFromTemplate([
    { label: 'Configurações da Barra', click: openSettings },
    { type: 'separator' },
    on ? { label: 'Voltar para a barra do Windows', click: () => setEnabled(false) }
      : { label: 'Usar a Barra', click: () => setEnabled(true) },
    { type: 'separator' },
    { label: 'Sair da Barra', click: () => app.quit() }
  ]);
}
function refreshTrayMenu() { if (tray) tray.setContextMenu(trayMenu()); }
function createTray() {
  tray = new Tray(nativeImage.createFromPath(path.join(ROOT, 'build', 'tray.png')));
  tray.setToolTip('Barra');
  tray.setContextMenu(trayMenu());
  tray.on('click', openSettings);
}

// ---------- Abrir junto com o Windows ----------
function applyAutoStart(on) {
  if (!app.isPackaged) return false;
  app.setLoginItemSettings({ openAtLogin: !!on, path: process.execPath, args: [] });
  return true;
}
function autoStartOn() {
  if (!app.isPackaged) return false;
  return app.getLoginItemSettings({ path: process.execPath, args: [] }).openAtLogin;
}

// ---------- Mídia ----------
media.on('state', (s) => sendBar('media:state', s));
media.on('art', (a) => sendBar('media:art', a));
function inBar(item) { const z = config().zones; return z.left.includes(item) || z.center.includes(item) || z.right.includes(item); }
function applyWidgets() {
  media.setActive(inBar('media'));
  if (inBar('weather')) refreshWeather(); else weatherState = null;
}

// ---------- Clima ----------
let weatherState = null;
let weatherTimer = null;
async function refreshWeather() {
  clearTimeout(weatherTimer);
  const c = config();
  if (!inBar('weather') || c.weatherLat == null || c.weatherLon == null) { weatherState = null; sendBar('weather', null); return; }
  try {
    weatherState = { ...(await weather.forecast(c.weatherLat, c.weatherLon)), city: c.weatherName || c.weatherCity };
    sendBar('weather', weatherState);
  } catch { /* sem internet: tenta de novo mais tarde */ }
  weatherTimer = setTimeout(refreshWeather, 30 * 60 * 1000);
}

// ---------- IPC ----------
const safe = (fn) => async (e, ...args) => {
  try { return { ok: true, data: await fn(e, ...args) }; } catch (err) { return { ok: false, error: err.message || String(err) }; }
};

ipcMain.handle('config:get', safe(() => fullConfig()));
ipcMain.handle('config:set', safe((_e, patch) => {
  if (patch && 'autoStart' in patch) { applyAutoStart(patch.autoStart); delete patch.autoStart; }
  if (patch && 'enabled' in patch) { setEnabled(patch.enabled); delete patch.enabled; }
  const before = config();
  const geo = ['mode', 'height', 'gap'].some((k) => patch && k in patch);
  store.setConfig(patch || {});
  if (geo) placeBar();
  if (patch && ('zones' in patch)) applyWidgets();
  if (patch && 'pinned' in patch) pushApps(true);
  if (patch && ('weatherLat' in patch || 'weatherLon' in patch)) refreshWeather();
  if (patch && 'hideFullscreen' in patch) applyFullscreen();
  void before;
  const full = fullConfig();
  broadcast('config', full);
  return full;
}));
ipcMain.handle('config:reset', safe(() => { store.reset(); placeBar(); applyWidgets(); const f = fullConfig(); broadcast('config', f); return f; }));
ipcMain.handle('config:presets', safe(() => store.GLASS_PRESETS));

ipcMain.handle('icon:get', safe((_e, target) => getIcon(target)));

// Apps
function findGroup(key) { return apps.group(config().pinned || [], state.windows.list, state.windows.fg).find((g) => g.key === key); }
ipcMain.handle('apps:launch', safe((_e, key) => {
  const g = findGroup(key);
  if (!g) return false;
  if (g.pin) return apps.launch(g.pin);
  if (g.aumid && g.aumid.includes('!')) return apps.launch({ launch: { kind: 'aumid', value: g.aumid } });
  if (g.exe) return apps.launch({ launch: { kind: 'exe', value: g.exe } });
  return false;
}));
ipcMain.on('win:activate', (_e, h) => { if (/^\d+$/.test(String(h))) sh.send('act ' + h); });
ipcMain.on('win:minimize', (_e, h) => { if (/^\d+$/.test(String(h))) sh.send('min ' + h); });
ipcMain.on('win:close', (_e, h) => { if (/^\d+$/.test(String(h))) sh.send('close ' + h); });
ipcMain.handle('apps:pin', safe(async (_e, key) => {
  const g = findGroup(key);
  if (!g || g.pinned || !g.windows.length) return false;
  const w = state.windows.list.find((x) => x.h === g.windows[0].h);
  if (!w) return false;
  const pin = await apps.pinFromWindow(w);
  const list = (config().pinned || []).filter((p) => p.id !== pin.id);
  store.setConfig({ pinned: [...list, pin] });
  pushApps(true);
  sendSettings('config', fullConfig());
  return true;
}));
ipcMain.handle('apps:unpin', safe((_e, key) => {
  store.setConfig({ pinned: (config().pinned || []).filter((p) => p.id !== key) });
  pushApps(true);
  sendSettings('config', fullConfig());
  return true;
}));
ipcMain.handle('apps:reorder', safe((_e, ids) => {
  if (!Array.isArray(ids)) return false;
  const cur = config().pinned || [];
  const byId = new Map(cur.map((p) => [p.id, p]));
  const next = ids.map((id) => byId.get(id)).filter(Boolean);
  for (const p of cur) if (!next.includes(p)) next.push(p);
  store.setConfig({ pinned: next });
  pushApps(true);
  sendSettings('config', fullConfig());
  return true;
}));
ipcMain.handle('apps:installed', safe(() => apps.installedApps()));
ipcMain.handle('apps:addPin', safe((_e, pin) => {
  if (!pin || typeof pin.id !== 'string') return false;
  const list = (config().pinned || []).filter((p) => p.id !== pin.id);
  store.setConfig({ pinned: [...list, pin] });
  pushApps(true);
  return fullConfig();
}));
ipcMain.handle('apps:pickFile', safe(async () => {
  const r = await dialog.showOpenDialog(settingsWin || undefined, {
    title: 'Escolha um programa para fixar na Barra',
    properties: ['openFile'],
    filters: [{ name: 'Programas e atalhos', extensions: ['exe', 'lnk'] }]
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const pin = apps.pinFromFile(r.filePaths[0]);
  const list = (config().pinned || []).filter((p) => p.id !== pin.id);
  store.setConfig({ pinned: [...list, pin] });
  pushApps(true);
  return fullConfig();
}));
ipcMain.handle('apps:reimport', safe(async () => {
  const pins = await apps.importWindowsPins();
  store.setConfig({ pinned: pins });
  pushApps(true);
  return fullConfig();
}));

// Atalhos e telas do Windows (lista fechada: a página não manda comandos livres).
const KEYS = { start: 'win', search: 'win+s', taskview: 'win+tab', desktop: 'win+d', quick: 'win+a', notif: 'win+n', settings: 'win+i', explorer: 'win+e' };
ipcMain.on('shell:keys', (_e, name) => { if (KEYS[name]) sh.send('keys ' + KEYS[name]); });
ipcMain.on('shell:tray', () => sh.send('tray'));
const OPEN = {
  network: 'ms-settings:network', wifi: 'ms-settings:network-wifi', sound: 'ms-settings:sound', power: 'ms-settings:powersleep',
  battery: 'ms-settings:batterysaver', date: 'ms-settings:dateandtime', background: 'ms-settings:personalization-background',
  mixer: 'ms-settings:apps-volume', taskmgr: 'taskmgr', bin: 'bin'
};
ipcMain.on('shell:open', (_e, name) => {
  const u = OPEN[name];
  if (!u) return;
  if (u === 'bin') spawn('explorer.exe', ['shell:RecycleBinFolder'], { detached: true, windowsHide: true }).on('error', () => {}).unref();
  else if (u === 'taskmgr') spawn('taskmgr.exe', [], { detached: true }).on('error', () => {}).unref();
  else shell.openExternal(u);
});
ipcMain.on('shell:binEmpty', () => sh.send('binempty'));

// Volume
let mixerOn = false;
ipcMain.on('vol:set', (_e, v) => { const n = Math.round(Number(v)); if (n >= 0 && n <= 100) sh.send('vol ' + n); });
ipcMain.on('vol:mute', (_e, on) => sh.send('mute ' + (on ? 1 : 0)));
ipcMain.on('vol:mixer', (_e, on) => { mixerOn = !!on; sh.send('mixer ' + (on ? 1 : 0)); });
ipcMain.on('vol:app', (_e, pid, v) => { const p = Math.round(Number(pid)), n = Math.round(Number(v)); if (p > 0 && n >= 0 && n <= 100) sh.send(`appvol ${p} ${n}`); });
ipcMain.on('vol:appMute', (_e, pid, on) => { const p = Math.round(Number(pid)); if (p > 0) sh.send(`appmute ${p} ${on ? 1 : 0}`); });
ipcMain.handle('vol:appIcon', safe((_e, exe) => (typeof exe === 'string' && /\.exe$/i.test(exe) ? getIcon(exe) : null)));

// Mídia
ipcMain.on('media:cmd', (_e, cmd, id, arg) => media.command(cmd, id, arg));
ipcMain.handle('media:focus', safe((_e, id) => media.focusPlayer(id)));

// Clima
ipcMain.handle('weather:search', safe((_e, q) => weather.search(q)));
ipcMain.handle('weather:refresh', safe(() => refreshWeather()));

// Processador, memória e disco.
let lastCpu = os.cpus();
ipcMain.handle('sys:stats', safe(() => {
  const now = os.cpus();
  let idle = 0, total = 0;
  now.forEach((c, i) => {
    const p = lastCpu[i] ? lastCpu[i].times : { user: 0, nice: 0, sys: 0, idle: 0, irq: 0 };
    const t = c.times;
    idle += t.idle - p.idle;
    total += (t.user - p.user) + (t.nice - p.nice) + (t.sys - p.sys) + (t.idle - p.idle) + (t.irq - p.irq);
  });
  lastCpu = now;
  let disk = null;
  try { const s = fs.statfsSync((process.env.SystemDrive || 'C:') + '\\'); disk = { total: s.blocks * s.bsize, free: s.bavail * s.bsize }; } catch { disk = null; }
  return { cpu: total > 0 ? Math.round((1 - idle / total) * 100) : 0, totalMem: os.totalmem(), freeMem: os.freemem(), uptime: os.uptime(), disk, cpuName: (now[0] && now[0].model || '').trim(), cores: now.length };
}));

ipcMain.on('settings:open', () => openSettings());
ipcMain.on('settings:close', () => settingsWin?.close());
ipcMain.on('settings:minimize', () => settingsWin?.minimize());
ipcMain.on('barra:quit', () => app.quit());

// ---------- Atualização automática (GitHub Releases) ----------
function setUpdate(s) { updateState = s; sendSettings('update', s); }
function setupUpdater() {
  if (!app.isPackaged) { setUpdate({ state: 'dev' }); return; }
  ({ autoUpdater: updater } = require('electron-updater'));
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.on('checking-for-update', () => setUpdate({ state: 'checking' }));
  updater.on('update-available', (i) => setUpdate({ state: 'available', version: i.version }));
  updater.on('update-not-available', () => setUpdate({ state: 'latest' }));
  updater.on('download-progress', (p) => setUpdate({ state: 'downloading', percent: Math.round(p.percent) }));
  updater.on('update-downloaded', (i) => setUpdate({ state: 'ready', version: i.version }));
  updater.on('error', () => setUpdate({ state: 'error' }));
  const check = () => updater.checkForUpdates().catch(() => setUpdate({ state: 'error' }));
  setTimeout(check, 8000);
  setInterval(check, 4 * 60 * 60 * 1000);
}
ipcMain.handle('update:get', safe(() => updateState));
ipcMain.handle('update:check', safe(async () => { if (!updater) { setUpdate({ state: 'dev' }); return false; } await updater.checkForUpdates(); return true; }));
ipcMain.on('update:install', () => { if (updater) updater.quitAndInstall(false, true); });

// ---------- Início ----------
// Placa de vídeo reiniciou, PC voltou da suspensão ou da tela de bloqueio: redesenha a Barra
// (até ela confirmar que está desenhada, a barra do Windows fica à vista).
app.on('child-process-gone', (_e, d) => {
  if (!d || d.type !== 'GPU') return;
  log('o processo de vídeo caiu: ' + d.reason);
  vis.painted = false; applyTaskbar();
  if (barWin && !barWin.isDestroyed()) barWin.webContents.invalidate();
});

app.whenReady().then(async () => {
  for (const ev of ['resume', 'unlock-screen']) powerMonitor.on(ev, () => { log('evento do sistema: ' + ev); if (barWin && !barWin.isDestroyed()) barWin.webContents.invalidate(); });
  log('Barra ' + app.getVersion() + ' abrindo');
  const cfg = config();
  if (app.isPackaged && !cfg.autoStartAsked) { applyAutoStart(true); store.setConfig({ autoStartAsked: true }); }
  startGuard();
  if (cfg.pinned === null) {
    try { store.setConfig({ pinned: await apps.importWindowsPins() }); } catch { store.setConfig({ pinned: [] }); }
  }
  createBar();
  createTray();
  sh.start();
  applyWidgets();
  setupUpdater();
  for (const ev of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(ev, () => setTimeout(placeBar, 300));
  systemPreferences.on('accent-color-changed', () => broadcast('accent', accent()));
  if (process.argv.includes('--settings') || (DEV && process.env.BARRA_SETTINGS_SHOT)) openSettings();
  apps.installedApps().catch(() => {}); // prepara a lista em segundo plano
  // Só no modo de teste: BARRA_QUIT_AFTER=ms fecha a Barra sozinha (pelo caminho normal de sair).
  // Só no modo de teste: BARRA_CRASH_AFTER=ms derruba a página da barra (para testar a recuperação).
  if (DEV && process.env.BARRA_CRASH_AFTER) setTimeout(() => { if (barWin && !barWin.isDestroyed()) barWin.webContents.forcefullyCrashRenderer(); }, Number(process.env.BARRA_CRASH_AFTER));
  if (DEV && process.env.BARRA_QUIT_AFTER) setTimeout(() => app.quit(), Number(process.env.BARRA_QUIT_AFTER));
});

app.on('window-all-closed', (e) => e.preventDefault());

// Sair: primeiro devolve a barra do Windows, depois fecha de verdade.
app.on('before-quit', (e) => {
  if (restored) return;
  e.preventDefault();
  if (quitting) return;
  quitting = true;
  if (barWin && !barWin.isDestroyed()) barWin.hide();
  const finish = () => {
    if (restored) return;
    restored = true;
    if (!state.trayHidden) clearFlag();
    media.stop();
    sh.stop();
    setTimeout(() => app.quit(), 50);
  };
  if (sh.running && state.trayHidden) {
    sh.once('tray', finish);
    sh.send('hide 0');
    setTimeout(finish, 2500);
  } else finish();
});
