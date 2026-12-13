// Gera renderer/icons.js com os ícones Solar (icones.js.org), além de build/icon.png
// (app e instalador), build/tray.png (bandeja) e renderer/logo.png.
// Rode com: npm run icons
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const solar = require('@iconify-json/solar/icons.json');

const root = path.join(__dirname, '..');

const WANT = {
  search: 'magnifer-linear',
  taskview: 'layers-minimalistic-linear',
  grid: 'widget-bold',
  wifi0: 'wi-fi-none-bold',
  wifi1: 'wi-fi-low-bold',
  wifi2: 'wi-fi-high-bold',
  wifi3: 'wi-fi-bold',
  wifiOff: 'wi-fi-cross-linear',
  global: 'global-linear',
  ethernet: 'monitor-linear',
  vol0: 'volume-cross-linear',
  vol1: 'volume-small-linear',
  vol2: 'volume-linear',
  vol3: 'volume-loud-linear',
  bat: 'battery-full-minimalistic-linear',
  batHalf: 'battery-half-minimalistic-linear',
  batLow: 'battery-low-minimalistic-linear',
  batCharge: 'battery-charge-minimalistic-linear',
  up: 'alt-arrow-up-linear',
  left: 'alt-arrow-left-linear',
  right: 'alt-arrow-right-linear',
  down: 'alt-arrow-down-linear',
  desktop: 'minimize-square-minimalistic-linear',
  music: 'music-note-2-bold',
  play: 'play-bold',
  pause: 'pause-bold',
  prev: 'skip-previous-bold',
  next: 'skip-next-bold',
  open: 'square-arrow-right-up-linear',
  cpu: 'cpu-bolt-linear',
  ram: 'server-square-linear',
  disk: 'ssd-round-linear',
  sun: 'sun-2-bold',
  moon: 'moon-bold',
  cloudSun: 'cloud-sun-2-bold',
  cloudMoon: 'cloudy-moon-bold',
  cloud: 'cloud-bold',
  fog: 'sun-fog-bold',
  rain: 'cloud-rain-bold',
  snow: 'cloud-snowfall-bold',
  storm: 'cloud-bolt-bold',
  drop: 'waterdrop-linear',
  wind: 'wind-linear',
  trash: 'trash-bin-minimalistic-linear',
  trashFull: 'trash-bin-trash-linear',
  calendar: 'calendar-linear',
  bell: 'bell-linear',
  settings: 'settings-linear',
  settingsBold: 'settings-bold',
  pin: 'pin-linear',
  unpin: 'pin-off-linear',
  close: 'close-circle-linear',
  closeLine: 'close-linear',
  add: 'add-linear',
  addCircle: 'add-circle-linear',
  window: 'window-frame-linear',
  rocket: 'rocket-2-linear',
  palette: 'palette-linear',
  paint: 'paint-brush-linear',
  waterdrops: 'waterdrops-linear',
  magic: 'magic-stick-3-linear',
  layout: 'widget-4-linear',
  widgetAdd: 'widget-add-linear',
  tuning: 'tuning-2-linear',
  display: 'display-linear',
  cursor: 'cursor-linear',
  moonLine: 'moon-linear',
  power: 'power-linear',
  download: 'download-minimalistic-linear',
  restart: 'restart-linear',
  undo: 'undo-left-round-linear',
  game: 'gamepad-linear',
  shield: 'shield-check-linear',
  eye: 'eye-linear',
  star: 'stars-minimalistic-linear',
  folder: 'folder-open-linear',
  info: 'info-circle-linear',
  danger: 'danger-triangle-linear',
  clock: 'clock-circle-linear',
  text: 'text-field-linear',
  sort: 'sort-horizontal-linear',
  minimize: 'minus-linear',
  winClose: 'close-linear',
  check: 'check-circle-linear',
  plug: 'plug-circle-linear',
  lightning: 'bolt-linear',
  hand: 'hand-stars-linear'
};

function lookup(set, name) {
  if (set.icons[name]) return { ...set.icons[name], _w: set.icons[name].width || set.width || 24, _h: set.icons[name].height || set.height || 24 };
  const alias = set.aliases && set.aliases[name];
  if (alias) return lookup(set, alias.parent);
  throw new Error('Ícone não encontrado: ' + name);
}
function svg(set, name) {
  const icon = lookup(set, name);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${icon._w} ${icon._h}" width="1em" height="1em">${icon.body}</svg>`;
}

// Símbolo da Barra: uma doca de vidro (pílula) com três apps, sobre a "tela".
const MARK = (fg, bg) => `
  <rect x="3" y="15" width="18" height="6" rx="3" fill="${fg}"/>
  <circle cx="7.6" cy="18" r="1.35" fill="${bg}"/>
  <circle cx="12" cy="18" r="1.35" fill="${bg}"/>
  <circle cx="16.4" cy="18" r="1.35" fill="${bg}"/>
  <rect x="5" y="3.5" width="14" height="8.5" rx="2.2" fill="none" stroke="${fg}" stroke-width="1.6" opacity="0.55"/>`;

const out = {};
for (const [key, name] of Object.entries(WANT)) out[key] = svg(solar, name);
out.logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em">${MARK('currentColor', 'var(--logo-bg, #0a0a0a)')}</svg>`;
fs.writeFileSync(
  path.join(root, 'renderer', 'icons.js'),
  '// Gerado por scripts/build-icons.js.\n' +
    '// Ícones: Solar (480 Design), licença CC BY 4.0. Via icones.js.org\n' +
    'window.ICONS = ' + JSON.stringify(out, null, 2) + ';\n'
);

// Ícone do app: quadrado arredondado preto com o símbolo branco.
const appSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <rect x="64" y="64" width="896" height="896" rx="208" fill="#0a0a0a"/>
  <rect x="64.5" y="64.5" width="895" height="895" rx="207.5" fill="none" stroke="#ffffff" stroke-opacity="0.12"/>
  <g transform="translate(232 232) scale(23.33)">${MARK('#fafafa', '#0a0a0a')}</g>
</svg>`;
const traySvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect x="2" y="2" width="60" height="60" rx="15" fill="#0a0a0a"/>
  <g transform="translate(6 6) scale(2.1667)">${MARK('#fafafa', '#0a0a0a')}</g>
</svg>`;

Promise.all([
  sharp(Buffer.from(appSvg)).resize(512, 512).png().toFile(path.join(root, 'build', 'icon.png')),
  sharp(Buffer.from(traySvg)).resize(32, 32).png().toFile(path.join(root, 'build', 'tray.png'))
])
  .then(() => fs.copyFileSync(path.join(root, 'build', 'icon.png'), path.join(root, 'renderer', 'logo.png')))
  .then(() => console.log('Ícones gerados.'))
  .catch((e) => { console.error(e); process.exit(1); });
