// Apps da barra: fixados + janelas abertas, agrupados por app (como a barra do Windows faz).
const { shell } = require('electron');
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

// ---------- Chaves que identificam um app ----------
// Uma janela e um app fixado são "o mesmo app" quando têm alguma chave em comum.
function family(p) {
  const m = /\\windowsapps\\([^\\]+)\\/i.exec(p || '');
  if (!m) return '';
  const parts = m[1].split('_');
  return parts.length >= 3 ? (parts[0] + '_' + parts[parts.length - 1]).toLowerCase() : '';
}
function keysFor(exe, aumid) {
  const keys = [];
  if (aumid) {
    keys.push('a:' + aumid.toLowerCase());
    if (aumid.includes('!')) keys.push('pkg:' + aumid.split('!')[0].toLowerCase());
  }
  if (exe) {
    const e = exe.toLowerCase();
    const fam = family(e);
    if (fam) keys.push('pkg:' + fam);
    keys.push('e:' + e);
    const base = path.basename(e);
    if (base !== 'applicationframehost.exe') keys.push('n:' + base);
  }
  return keys;
}

// ---------- Fixados da barra do Windows (importados na primeira vez) ----------
const PIN_DIR = () => path.join(process.env.APPDATA || '', 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar');

function pinFromLnk(lnk, name) {
  let d = {};
  try { d = shell.readShortcutLink(lnk); } catch { d = {}; }
  const keys = [];
  if (d.target) keys.push(...keysFor(d.target, ''));
  if (d.appUserModelId) keys.push(...keysFor('', d.appUserModelId));
  const ps = /--processStart\s+"?([^"\s]+\.exe)/i.exec(d.args || ''); // apps como o Discord abrem por um "Update.exe"
  if (ps) keys.push('n:' + ps[1].toLowerCase());
  if (!d.target && /explor/i.test(name)) keys.push('n:explorer.exe'); // Explorador de Arquivos
  return {
    id: 'lnk:' + lnk.toLowerCase(),
    name: name.replace(/\s*\(\d+\)$/, ''),
    launch: { kind: 'lnk', value: lnk, args: '' },
    icon: lnk,
    keys: [...new Set(keys)]
  };
}

function importWindowsPins() {
  return new Promise((resolve) => {
    let files = [];
    try { files = fs.readdirSync(PIN_DIR()).filter((f) => /\.lnk$/i.test(f)); } catch { files = []; }
    if (!files.length) { resolve([]); return; }
    // A ordem (e quais ainda estão fixados) fica num valor do registro com os nomes dos atalhos.
    execFile('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Taskband', '/v', 'Favorites'], { windowsHide: true }, (err, stdout) => {
      let order = files.map((f, i) => ({ f, at: i }));
      const m = !err && /REG_BINARY\s+([0-9A-F]+)/i.exec(stdout || '');
      if (m) {
        const blob = Buffer.from(m[1], 'hex');
        const found = files.map((f) => ({ f, at: blob.indexOf(Buffer.from(f, 'utf16le')) })).filter((x) => x.at >= 0);
        if (found.length) order = found;
      }
      order.sort((a, b) => a.at - b.at);
      resolve(order.map((x) => pinFromLnk(path.join(PIN_DIR(), x.f), x.f.replace(/\.lnk$/i, ''))));
    });
  });
}

// ---------- Lista de apps instalados (para fixar pelas configurações) ----------
let startApps = null;
function walk(dir, out, depth = 0) {
  let list = [];
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const d of list) {
    const p = path.join(dir, d.name);
    if (d.isDirectory() && depth < 3) walk(p, out, depth + 1);
    else if (/\.lnk$/i.test(d.name) && !/desinstal|uninstall|readme|leia-me|help|ajuda|website|site/i.test(d.name)) out.push(p);
  }
}
function installedApps() {
  if (startApps) return Promise.resolve(startApps);
  return new Promise((resolve) => {
    const lnks = [];
    walk(path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs'), lnks);
    walk(path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs'), lnks);
    const byName = new Map();
    for (const l of lnks) {
      const name = path.basename(l).replace(/\.lnk$/i, '');
      if (!byName.has(name.toLowerCase())) byName.set(name.toLowerCase(), pinFromLnk(l, name));
    }
    // Apps da Microsoft Store (não têm atalho .lnk): Get-StartApps lista com o "AppID".
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-StartApps | Where-Object { $_.AppID -like "*!*" } | Select-Object Name, AppID | ConvertTo-Json -Compress'],
    { windowsHide: true, maxBuffer: 8 * 1024 * 1024, timeout: 20000 }, (err, stdout) => {
      let uwp = [];
      try { uwp = JSON.parse(stdout || '[]'); if (!Array.isArray(uwp)) uwp = [uwp]; } catch { uwp = []; }
      for (const u of uwp) {
        if (!u || !u.Name || !u.AppID) continue;
        const k = String(u.Name).toLowerCase();
        if (byName.has(k)) continue;
        byName.set(k, {
          id: 'aumid:' + u.AppID.toLowerCase(),
          name: u.Name,
          launch: { kind: 'aumid', value: u.AppID, args: '' },
          icon: 'shell:AppsFolder\\' + u.AppID,
          keys: keysFor('', u.AppID)
        });
      }
      startApps = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      resolve(startApps);
    });
  });
}

// App fixado a partir de uma janela aberta ("Fixar na barra").
async function pinFromWindow(w) {
  const keys = keysFor(w.e, w.a);
  const fam = family(w.e);
  if (w.a && w.a.includes('!')) return { id: 'aumid:' + w.a.toLowerCase(), name: w.d || w.t, launch: { kind: 'aumid', value: w.a, args: '' }, icon: 'shell:AppsFolder\\' + w.a, keys };
  if (fam) {
    // App da Loja: acha o AppID dele na lista de apps instalados.
    const list = await installedApps();
    const hit = list.find((x) => x.launch.kind === 'aumid' && x.launch.value.toLowerCase().startsWith(fam.split('_')[0]));
    if (hit) return { ...hit, keys: [...new Set([...hit.keys, ...keys])] };
  }
  return { id: 'exe:' + (w.e || '').toLowerCase(), name: w.d || path.basename(w.e || '', '.exe'), launch: { kind: 'exe', value: w.e, args: '' }, icon: w.e, keys };
}

function pinFromFile(file) {
  if (/\.lnk$/i.test(file)) return pinFromLnk(file, path.basename(file).replace(/\.lnk$/i, ''));
  return { id: 'exe:' + file.toLowerCase(), name: path.basename(file).replace(/\.exe$/i, ''), launch: { kind: 'exe', value: file, args: '' }, icon: file, keys: keysFor(file, '') };
}

// ---------- Abrir um app ----------
function launch(pin) {
  const l = pin && pin.launch;
  if (!l || typeof l.value !== 'string') return false;
  if (l.kind === 'aumid') {
    spawn('explorer.exe', ['shell:AppsFolder\\' + l.value], { windowsHide: true, detached: true }).on('error', () => {}).unref();
    return true;
  }
  if (!fs.existsSync(l.value)) return false;
  if (l.kind === 'exe') {
    spawn(l.value, [], { cwd: path.dirname(l.value), detached: true, stdio: 'ignore' }).on('error', () => { shell.openPath(l.value); }).unref();
    return true;
  }
  shell.openPath(l.value);
  return true;
}

// ---------- Agrupar ----------
// pinned: lista de fixados; wins: janelas abertas (da ponte); fg: janela da frente.
function group(pinned, wins, fg) {
  const groups = (pinned || []).map((p) => ({ key: p.id, name: p.name, pinned: true, pin: p, icon: p.icon, windows: [] }));
  const byKey = new Map();
  groups.forEach((g, i) => { for (const k of g.pin.keys || []) if (!byKey.has(k)) byKey.set(k, i); });
  const extra = new Map();
  for (const w of wins || []) {
    const keys = keysFor(w.e, w.a);
    // Primeiro as chaves mais específicas (app da Loja, ID do app), depois o .exe e o nome do .exe.
    let idx = -1;
    for (const prefix of ['a:', 'pkg:', 'e:', 'n:']) {
      for (const k of keys) if (k.startsWith(prefix) && byKey.has(k)) { idx = byKey.get(k); break; }
      if (idx >= 0) break;
    }
    const win = { h: w.h, t: w.t, m: !!w.m, active: w.h === fg };
    if (idx >= 0) { groups[idx].windows.push(win); continue; }
    const fam = family(w.e);
    const gk = w.a ? 'a:' + w.a.toLowerCase() : fam ? 'pkg:' + fam : 'e:' + (w.e || w.h).toLowerCase();
    if (!extra.has(gk)) {
      const host = /applicationframehost\.exe$/i.test(w.e || '');
      extra.set(gk, {
        key: gk,
        name: host ? w.t : (w.d || path.basename(w.e || '', '.exe') || w.t),
        pinned: false,
        icon: w.a && w.a.includes('!') ? 'shell:AppsFolder\\' + w.a : (w.e || ''),
        exe: w.e, aumid: w.a,
        windows: []
      });
    }
    extra.get(gk).windows.push(win);
  }
  const all = [...groups, ...extra.values()];
  for (const g of all) g.active = g.windows.some((w) => w.active);
  return all;
}

module.exports = { importWindowsPins, installedApps, pinFromWindow, pinFromFile, launch, group, keysFor };
