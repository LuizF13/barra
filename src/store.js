// Configurações da Barra, guardadas num arquivo JSON na pasta de dados do usuário.
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

// Tudo o que pode ir na barra (o editor das configurações usa esta lista).
const ITEMS = ['start', 'search', 'taskview', 'apps', 'clock', 'volume', 'network', 'battery', 'tray', 'desktop', 'media', 'cpu', 'weather', 'trash', 'sep'];
const ZONES = ['left', 'center', 'right'];
const GLASS = ['liquid', 'clear', 'dark', 'tinted', 'solid'];

// Cada estilo de vidro tem valores próprios; escolher um estilo aplica estes valores (dá para ajustar depois).
const GLASS_PRESETS = {
  liquid: { tint: '#ffffff', tintAmount: 10, blur: 3, refraction: 70 },
  clear: { tint: '#ffffff', tintAmount: 45, blur: 26, refraction: 25 },
  dark: { tint: '#101014', tintAmount: 55, blur: 26, refraction: 25 },
  tinted: { tint: '#3b82f6', tintAmount: 38, blur: 20, refraction: 35 },
  solid: { tint: '#18181b', tintAmount: 100, blur: 0, refraction: 0 }
};

const DEFAULTS = {
  enabled: true,           // usar a Barra no lugar da barra do Windows
  mode: 'full',            // 'full' barra inteira | 'dock' doca flutuante
  height: 48,              // altura da barra, em pontos
  iconSize: 26,            // tamanho dos ícones dos apps
  glass: 'liquid',
  ...GLASS_PRESETS.liquid,
  shine: true,             // brilho na borda do vidro
  shadow: true,            // sombra embaixo (doca)
  radius: 22,              // cantos da doca
  gap: 8,                  // distância da doca até a borda de baixo
  magnify: true,           // doca: ícones crescem quando o mouse passa
  accent: 'system',        // cor de destaque: 'system' (a do Windows) ou #rrggbb
  textColor: 'auto',       // 'auto' (pelo papel de parede), 'light' ou 'dark'
  startIcon: 'windows',    // windows | logo | grid | circle
  indicator: 'line',       // marcador de app aberto: 'line' ou 'dot'
  clockSeconds: false,
  clockDate: true,
  weatherCity: '',
  weatherName: '',
  weatherLat: null,
  weatherLon: null,
  zones: {
    left: ['media'],
    center: ['start', 'search', 'apps'],
    right: ['tray', 'network', 'volume', 'battery', 'clock', 'desktop']
  },
  pinned: null,            // null = ainda não importou os fixados da barra do Windows
  hideFullscreen: true,
  appearance: 'light',     // janela de configurações: light, dark ou system
  winButtons: 'mac',
  autoStartAsked: false
};

const file = (name) => path.join(app.getPath('userData'), name);
function read(name, fallback) {
  try { return JSON.parse(fs.readFileSync(file(name), 'utf8').replace(/^﻿/, '')); } catch { return fallback; }
}
function write(name, data) {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(file(name), JSON.stringify(data, null, 2));
  } catch { /* sem espaço ou sem permissão: segue com o que está na memória */ }
}

const clamp = (v, a, b, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
const isHex = (s) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);

function cleanZones(z) {
  const out = { left: [], center: [], right: [] };
  const used = new Set();
  for (const k of ZONES) {
    for (const it of Array.isArray(z && z[k]) ? z[k] : []) {
      if (!ITEMS.includes(it)) continue;
      if (it !== 'sep' && used.has(it)) continue; // cada item só uma vez (o separador pode repetir)
      used.add(it);
      out[k].push(it);
    }
  }
  return out;
}
function cleanPinned(list) {
  if (!Array.isArray(list)) return null;
  return list.filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && p.launch && typeof p.launch.value === 'string')
    .slice(0, 60)
    .map((p) => ({
      id: p.id.slice(0, 200),
      name: p.name.slice(0, 120),
      launch: { kind: ['lnk', 'exe', 'aumid'].includes(p.launch.kind) ? p.launch.kind : 'exe', value: p.launch.value, args: typeof p.launch.args === 'string' ? p.launch.args : '' },
      icon: typeof p.icon === 'string' ? p.icon : p.launch.value,
      keys: Array.isArray(p.keys) ? p.keys.filter((k) => typeof k === 'string').slice(0, 8) : []
    }));
}

let cfg = null;
function config() {
  if (!cfg) {
    const saved = read('config.json', {});
    cfg = { ...DEFAULTS, ...saved };
    cfg.zones = cleanZones(saved.zones || DEFAULTS.zones);
    cfg.pinned = cleanPinned(saved.pinned);
  }
  return cfg;
}

function setConfig(patch) {
  const next = { ...config() };
  if (!patch || typeof patch !== 'object') return next;
  if ('glass' in patch && GLASS.includes(patch.glass)) {
    next.glass = patch.glass;
    if (patch.applyPreset !== false) Object.assign(next, GLASS_PRESETS[patch.glass]);
  }
  if ('mode' in patch && (patch.mode === 'full' || patch.mode === 'dock')) next.mode = patch.mode;
  if ('height' in patch) next.height = clamp(patch.height, 36, 80, 48);
  if ('iconSize' in patch) next.iconSize = clamp(patch.iconSize, 16, 48, 26);
  if ('tint' in patch && isHex(patch.tint)) next.tint = patch.tint.toLowerCase();
  if ('tintAmount' in patch) next.tintAmount = clamp(patch.tintAmount, 0, 100, 20);
  if ('blur' in patch) next.blur = clamp(patch.blur, 0, 40, 6);
  if ('refraction' in patch) next.refraction = clamp(patch.refraction, 0, 100, 60);
  if ('radius' in patch) next.radius = clamp(patch.radius, 0, 40, 22);
  if ('gap' in patch) next.gap = clamp(patch.gap, 0, 40, 8);
  if ('accent' in patch && (patch.accent === 'system' || isHex(patch.accent))) next.accent = patch.accent;
  if ('textColor' in patch && ['auto', 'light', 'dark'].includes(patch.textColor)) next.textColor = patch.textColor;
  if ('startIcon' in patch && ['windows', 'logo', 'grid', 'circle'].includes(patch.startIcon)) next.startIcon = patch.startIcon;
  if ('indicator' in patch && ['line', 'dot'].includes(patch.indicator)) next.indicator = patch.indicator;
  if ('appearance' in patch && ['light', 'dark', 'system'].includes(patch.appearance)) next.appearance = patch.appearance;
  if ('winButtons' in patch && ['mac', 'windows'].includes(patch.winButtons)) next.winButtons = patch.winButtons;
  if ('zones' in patch) next.zones = cleanZones(patch.zones);
  if ('pinned' in patch) next.pinned = cleanPinned(patch.pinned) || [];
  if ('weatherCity' in patch && typeof patch.weatherCity === 'string') next.weatherCity = patch.weatherCity.slice(0, 80);
  if ('weatherName' in patch && typeof patch.weatherName === 'string') next.weatherName = patch.weatherName.slice(0, 120);
  if ('weatherLat' in patch) next.weatherLat = Number.isFinite(Number(patch.weatherLat)) && patch.weatherLat !== null ? Number(patch.weatherLat) : null;
  if ('weatherLon' in patch) next.weatherLon = Number.isFinite(Number(patch.weatherLon)) && patch.weatherLon !== null ? Number(patch.weatherLon) : null;
  for (const k of ['enabled', 'shine', 'shadow', 'magnify', 'clockSeconds', 'clockDate', 'hideFullscreen', 'autoStartAsked']) if (k in patch) next[k] = !!patch[k];
  cfg = next;
  write('config.json', cfg);
  return cfg;
}

function reset() {
  const keep = { pinned: config().pinned, autoStartAsked: config().autoStartAsked, weatherCity: config().weatherCity, weatherName: config().weatherName, weatherLat: config().weatherLat, weatherLon: config().weatherLon };
  cfg = { ...DEFAULTS, zones: cleanZones(DEFAULTS.zones), ...keep };
  write('config.json', cfg);
  return cfg;
}

module.exports = { config, setConfig, reset, ITEMS, GLASS_PRESETS, DEFAULTS };
