// Configurações da Barra. Tudo muda na barra na hora.
const api = window.barra;
const $ = (id) => document.getElementById(id);
const I = (k) => (window.ICONS && window.ICONS[k]) || '';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function paintIcons(root = document) { root.querySelectorAll('i[data-icon]').forEach((el) => { if (!el.innerHTML) el.innerHTML = I(el.dataset.icon); }); }
paintIcons();
// Bolinhas de cor: a própria cor de cada uma.
document.querySelectorAll('.swatches button[data-v^="#"]').forEach((b) => { b.style.background = b.dataset.v; });

document.querySelectorAll('[data-win]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.win === 'close') api.settings.close();
  if (b.dataset.win === 'minimize') api.settings.minimize();
}));
window.addEventListener('blur', () => document.body.classList.add('blurred'));
window.addEventListener('focus', () => document.body.classList.remove('blurred'));

// Tudo o que pode ir na barra.
const ITEMS = {
  start: { name: 'Iniciar', icon: 'grid' },
  search: { name: 'Pesquisar', icon: 'search' },
  taskview: { name: 'Visão de tarefas', icon: 'taskview' },
  apps: { name: 'Apps', icon: 'layout' },
  media: { name: 'Música', icon: 'music' },
  cpu: { name: 'Processador', icon: 'cpu' },
  weather: { name: 'Clima', icon: 'cloudSun' },
  trash: { name: 'Lixeira', icon: 'trash' },
  tray: { name: 'Ícones ocultos', icon: 'up' },
  network: { name: 'Rede', icon: 'wifi3' },
  volume: { name: 'Volume', icon: 'vol3' },
  battery: { name: 'Bateria', icon: 'bat' },
  clock: { name: 'Relógio', icon: 'clock' },
  desktop: { name: 'Área de trabalho', icon: 'desktop' },
  sep: { name: 'Separador', icon: 'minimize' }
};
const WIDGETS = [
  { id: 'media', icon: 'music', name: 'Música tocando', desc: 'Capa, nome e controles do que está tocando (Spotify, YouTube...).' },
  { id: 'cpu', icon: 'cpu', name: 'Processador e memória', desc: 'Uso do PC em tempo real, com detalhes ao clicar.' },
  { id: 'weather', icon: 'cloudSun', name: 'Clima', desc: 'Temperatura agora e a previsão de 5 dias.' },
  { id: 'trash', icon: 'trash', name: 'Lixeira', desc: 'Mostra se está cheia; abrir e esvaziar.' },
  { id: 'taskview', icon: 'taskview', name: 'Visão de tarefas', desc: 'Todas as janelas e áreas de trabalho.' },
  { id: 'battery', icon: 'bat', name: 'Bateria', desc: 'Porcentagem e tempo restante (em notebooks).' }
];
const ALIGN_ITEMS = ['start', 'search', 'taskview', 'apps'];

let cfg = {};
// Mudanças dos controles deslizantes vão em grupinhos, para não salvar o arquivo a cada pixel.
let pending = {};
let pendTimer = null;
function save(patch, now) {
  Object.assign(pending, patch);
  clearTimeout(pendTimer);
  const go = async () => { const p = pending; pending = {}; const r = await api.config.set(p); if (r.ok) { cfg = r.data; paint(); } };
  if (now) go(); else pendTimer = setTimeout(go, 60);
}
const inBar = (id) => ['left', 'center', 'right'].some((z) => (cfg.zones[z] || []).includes(id));
function setSeg(id, v) { document.querySelectorAll(`#${id} button`).forEach((b) => b.classList.toggle('active', b.dataset.v === String(v))); }
function setRange(id, v) { const el = $(id); if (document.activeElement !== el) el.value = v; el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min)) * 100 + '%'); }

function paint() {
  $('version').textContent = cfg.version || '—';
  $('enabled').checked = !!cfg.enabled;
  $('enabledText').textContent = cfg.enabled ? 'A Barra está no lugar da barra do Windows.' : 'Desligada: a barra do Windows está de volta.';
  $('backBtn').disabled = !cfg.enabled;
  document.querySelectorAll('#glass button').forEach((b) => b.classList.toggle('active', b.dataset.v === cfg.glass));
  // Cor do vidro e de destaque
  const tintKnown = [...document.querySelectorAll('#tint button')].some((b) => b.dataset.v === cfg.tint);
  document.querySelectorAll('#tint button').forEach((b) => b.classList.toggle('active', b.dataset.v === cfg.tint));
  document.querySelector('#tint .custom').classList.toggle('active', !tintKnown);
  $('tintCustom').value = cfg.tint;
  const accKnown = [...document.querySelectorAll('#accent button')].some((b) => b.dataset.v === cfg.accent);
  document.querySelectorAll('#accent button').forEach((b) => b.classList.toggle('active', b.dataset.v === cfg.accent));
  document.querySelector('#accent .custom').classList.toggle('active', !accKnown);
  if (cfg.accent !== 'system') $('accentCustom').value = cfg.accent;
  setRange('tintAmount', cfg.tintAmount);
  $('tintAmountText').textContent = `${cfg.tintAmount}% de cor no vidro.`;
  setRange('blur', cfg.blur);
  setRange('refraction', cfg.refraction);
  $('refraction').closest('.row').classList.toggle('hide', cfg.glass === 'solid');
  $('blur').closest('.row').classList.toggle('hide', cfg.glass === 'solid');
  $('shine').checked = !!cfg.shine;
  setSeg('textColor', cfg.textColor);
  // Formato
  setSeg('mode', cfg.mode);
  setSeg('align', (cfg.zones.center || []).includes('apps') ? 'center' : 'left');
  setRange('height', cfg.height); $('heightText').textContent = `${cfg.height} pontos.`;
  setRange('iconSize', cfg.iconSize); $('iconText').textContent = `${cfg.iconSize} pontos.`;
  setRange('radius', cfg.radius);
  setRange('gap', cfg.gap); $('gapText').textContent = `${cfg.gap} pontos.`;
  $('magnify').checked = !!cfg.magnify;
  $('shadow').checked = !!cfg.shadow;
  document.querySelectorAll('.dock-only').forEach((r) => r.classList.toggle('hide', cfg.mode !== 'dock'));
  setSeg('startIcon', cfg.startIcon);
  setSeg('indicator', cfg.indicator);
  // Itens e widgets
  paintEditor();
  paintWidgets();
  $('cityRow').classList.toggle('hide', !inBar('weather'));
  $('cityText').textContent = cfg.weatherName ? `Agora: ${cfg.weatherName}.` : 'Escolha a cidade para o widget de clima.';
  $('clockDate').checked = !!cfg.clockDate;
  $('clockSeconds').checked = !!cfg.clockSeconds;
  paintPins();
  // Sistema
  $('hideFullscreen').checked = !!cfg.hideFullscreen;
  $('autoStart').checked = !!cfg.autoStart;
  $('autoSwitch').classList.toggle('off', !cfg.packaged);
  $('autoText').textContent = cfg.packaged ? 'A Barra aparece sozinha quando você liga o PC.' : 'Disponível no app instalado (agora está em modo de teste).';
  setSeg('appearance', cfg.appearance);
  setSeg('winButtons', cfg.winButtons);
  document.body.classList.toggle('wb-windows', cfg.winButtons === 'windows');
  applyAppearance();
}

// ---------- Controles simples ----------
$('enabled').addEventListener('change', (e) => save({ enabled: e.target.checked }, true));
$('backBtn').addEventListener('click', () => save({ enabled: false }, true));
$('glass').addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b) save({ glass: b.dataset.v }, true); });
$('tint').addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b) save({ tint: b.dataset.v }, true); });
$('tintCustom').addEventListener('input', (e) => save({ tint: e.target.value }));
$('accent').addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b) save({ accent: b.dataset.v }, true); });
$('accentCustom').addEventListener('input', (e) => save({ accent: e.target.value }));
for (const id of ['tintAmount', 'blur', 'refraction', 'height', 'iconSize', 'radius', 'gap']) {
  $(id).addEventListener('input', (e) => { setRange(id, e.target.value); save({ [id]: Number(e.target.value) }); });
}
for (const id of ['shine', 'magnify', 'shadow', 'clockDate', 'clockSeconds', 'hideFullscreen', 'autoStart']) {
  $(id).addEventListener('change', (e) => save({ [id]: e.target.checked }, true));
}
for (const id of ['textColor', 'mode', 'startIcon', 'indicator', 'appearance', 'winButtons']) {
  $(id).addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b) save({ [id]: b.dataset.v }, true); });
}
// Desenhos do botão Iniciar
(() => {
  const W4 = '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="9.3" height="9.3" rx="2.2" fill="currentColor"/><rect x="12.7" y="2" width="9.3" height="9.3" rx="2.2" fill="currentColor"/><rect x="2" y="12.7" width="9.3" height="9.3" rx="2.2" fill="currentColor"/><rect x="12.7" y="12.7" width="9.3" height="9.3" rx="2.2" fill="currentColor"/></svg>';
  const ORB = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="currentColor"/><ellipse cx="12" cy="7.5" rx="6" ry="3" fill="#fff" opacity="0.4"/></svg>';
  const map = { windows: W4, logo: I('logo'), grid: I('grid'), circle: ORB };
  document.querySelectorAll('#startIcon button').forEach((b) => { b.innerHTML = map[b.dataset.v]; });
})();
// Alinhamento: leva o Iniciar e os apps para a esquerda ou para o centro.
$('align').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-v]');
  if (!b) return;
  const z = { left: [...cfg.zones.left], center: [...cfg.zones.center], right: [...cfg.zones.right] };
  const moving = ALIGN_ITEMS.filter((id) => z.left.includes(id) || z.center.includes(id));
  z.left = z.left.filter((id) => !moving.includes(id));
  z.center = z.center.filter((id) => !moving.includes(id));
  if (b.dataset.v === 'left') z.left = [...moving, ...z.left];
  else z.center = [...moving, ...z.center];
  save({ zones: z }, true);
});

// ---------- Editor de itens (arrastar entre esquerda, centro e direita) ----------
let drag = null; // { zone, index } ou { add: id }
function chip(id, zone, index) {
  const c = document.createElement('div');
  c.className = 'chip';
  c.draggable = true;
  c.innerHTML = `<i data-icon="${ITEMS[id].icon}"></i>${esc(ITEMS[id].name)}<span class="x" title="Tirar da barra"><i data-icon="closeLine"></i></span>`;
  c.addEventListener('dragstart', (e) => { drag = { zone, index }; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id); });
  c.addEventListener('dragend', () => { c.classList.remove('dragging'); drag = null; document.querySelectorAll('.ez').forEach((z) => z.classList.remove('over')); });
  c.querySelector('.x').addEventListener('click', () => {
    const z = JSON.parse(JSON.stringify(cfg.zones));
    z[zone].splice(index, 1);
    save({ zones: z }, true);
  });
  return c;
}
function paintEditor() {
  for (const ez of document.querySelectorAll('.ez')) {
    const zone = ez.dataset.zone;
    const box = ez.querySelector('.chips');
    box.innerHTML = '';
    (cfg.zones[zone] || []).forEach((id, i) => { if (ITEMS[id]) box.appendChild(chip(id, zone, i)); });
  }
  const avail = $('avail');
  avail.innerHTML = '';
  for (const id of Object.keys(ITEMS)) {
    if (id !== 'sep' && inBar(id)) continue;
    const c = document.createElement('div');
    c.className = 'chip';
    c.draggable = true;
    c.innerHTML = `<i data-icon="${ITEMS[id].icon}"></i>${esc(ITEMS[id].name)}<span class="plus">+</span>`;
    c.addEventListener('click', () => addItem(id));
    c.addEventListener('dragstart', (e) => { drag = { add: id }; e.dataTransfer.setData('text/plain', id); });
    c.addEventListener('dragend', () => { drag = null; });
    avail.appendChild(c);
  }
  paintIcons($('editor')); paintIcons(avail);
}
function addItem(id) {
  const z = JSON.parse(JSON.stringify(cfg.zones));
  // Widgets entram à direita, antes dos ícones do sistema; o resto no fim da direita.
  const right = z.right;
  const at = right.indexOf('tray');
  if (['media', 'cpu', 'weather', 'trash'].includes(id) && at >= 0) right.splice(at, 0, id);
  else if (id === 'start' || id === 'apps' || id === 'search' || id === 'taskview') {
    const target = z.center.includes('apps') || !z.left.includes('apps') ? z.center : z.left;
    const ai = target.indexOf('apps');
    if (id === 'apps') target.push(id); else target.splice(ai >= 0 ? ai : target.length, 0, id);
  } else right.push(id);
  save({ zones: z }, true);
}
for (const ez of document.querySelectorAll('.ez')) {
  ez.addEventListener('dragover', (e) => { if (!drag) return; e.preventDefault(); ez.classList.add('over'); });
  ez.addEventListener('dragleave', (e) => { if (!ez.contains(e.relatedTarget)) ez.classList.remove('over'); });
  ez.addEventListener('drop', (e) => {
    e.preventDefault();
    ez.classList.remove('over');
    if (!drag) return;
    const zone = ez.dataset.zone;
    const z = JSON.parse(JSON.stringify(cfg.zones));
    // Posição: antes do primeiro item cujo meio está depois do mouse.
    const chips = [...ez.querySelectorAll('.chips .chip')];
    let idx = chips.length;
    for (let i = 0; i < chips.length; i++) {
      const r = chips[i].getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2 && e.clientY >= r.top - 4 ? e.clientX < r.left + r.width / 2 : e.clientY < r.top) { idx = i; break; }
      if (e.clientY >= r.top && e.clientY <= r.bottom && e.clientX < r.left + r.width / 2) { idx = i; break; }
    }
    let id;
    if (drag.add) id = drag.add;
    else {
      id = z[drag.zone][drag.index];
      z[drag.zone].splice(drag.index, 1);
      if (drag.zone === zone && drag.index < idx) idx--;
    }
    z[zone].splice(idx, 0, id);
    drag = null;
    save({ zones: z }, true);
  });
}

// ---------- Widgets ----------
function paintWidgets() {
  const box = $('widgets');
  box.innerHTML = WIDGETS.map((w) => `<button class="widget${inBar(w.id) ? ' on' : ''}" data-id="${w.id}">
      <span class="ic"><i data-icon="${w.icon}"></i></span>
      <span class="tx"><b>${esc(w.name)}</b><span>${esc(w.desc)}</span></span>
      <span class="tag">${inBar(w.id) ? 'Na barra' : 'Adicionar'}</span></button>`).join('');
  paintIcons(box);
}
$('widgets').addEventListener('click', (e) => {
  const b = e.target.closest('.widget');
  if (!b) return;
  const id = b.dataset.id;
  if (inBar(id)) {
    const z = JSON.parse(JSON.stringify(cfg.zones));
    for (const k of ['left', 'center', 'right']) z[k] = z[k].filter((x) => x !== id);
    save({ zones: z }, true);
  } else addItem(id);
});

// Cidade do clima
let cityTimer = null;
$('city').addEventListener('input', (e) => {
  clearTimeout(cityTimer);
  const q = e.target.value.trim();
  const res = $('cityResults');
  if (q.length < 2) { res.classList.remove('show'); return; }
  cityTimer = setTimeout(async () => {
    const r = await api.weather.search(q);
    if (!r.ok) { res.innerHTML = '<button disabled>Sem internet agora.</button>'; res.classList.add('show'); return; }
    if (!r.data.length) { res.innerHTML = '<button disabled>Nenhuma cidade encontrada.</button>'; res.classList.add('show'); return; }
    res.innerHTML = r.data.map((c, i) => `<button data-i="${i}">${esc(c.label)}</button>`).join('');
    res.classList.add('show');
    res.onclick = (ev) => {
      const b = ev.target.closest('button[data-i]');
      if (!b) return;
      const c = r.data[Number(b.dataset.i)];
      save({ weatherCity: c.name, weatherName: c.label, weatherLat: c.lat, weatherLon: c.lon }, true);
      res.classList.remove('show');
      $('city').value = '';
    };
  }, 350);
});
document.addEventListener('click', (e) => { if (!e.target.closest('.city')) $('cityResults').classList.remove('show'); });

// ---------- Apps fixados ----------
const iconCache = new Map();
function iconFor(target) {
  if (!target) return Promise.resolve(null);
  if (!iconCache.has(target)) iconCache.set(target, api.icon(target).then((r) => (r.ok ? r.data : null)).catch(() => null));
  return iconCache.get(target);
}
let pinDrag = null;
function paintPins() {
  const list = cfg.pinned || [];
  const box = $('pins');
  const key = JSON.stringify(list.map((p) => p.id));
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.innerHTML = '';
  list.forEach((p, i) => {
    const row = document.createElement('div');
    row.className = 'pin';
    row.draggable = true;
    row.innerHTML = `<span class="ph"></span><span class="nm">${esc(p.name)}</span><span class="rm" title="Tirar da barra"><i data-icon="trash"></i></span>`;
    iconFor(p.icon).then((u) => { if (u) { const img = new Image(); img.src = u; row.querySelector('.ph')?.replaceWith(img); } });
    row.querySelector('.rm').addEventListener('click', () => api.apps.unpin(p.id).then(() => api.config.get().then((r) => { if (r.ok) { cfg = r.data; paint(); } })));
    row.addEventListener('dragstart', () => { pinDrag = i; row.classList.add('dragging'); });
    row.addEventListener('dragend', () => { pinDrag = null; row.classList.remove('dragging'); box.querySelectorAll('.pin').forEach((x) => x.classList.remove('over')); });
    row.addEventListener('dragover', (e) => { if (pinDrag === null) return; e.preventDefault(); box.querySelectorAll('.pin').forEach((x) => x.classList.remove('over')); row.classList.add('over'); });
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      if (pinDrag === null || pinDrag === i) return;
      const ids = list.map((x) => x.id);
      const [m] = ids.splice(pinDrag, 1);
      ids.splice(pinDrag < i ? i - 1 : i, 0, m);
      pinDrag = null;
      api.apps.reorder(ids);
    });
    box.appendChild(row);
  });
  paintIcons(box);
}
$('pickFile').addEventListener('click', async () => { const r = await api.apps.pickFile(); if (r.ok && r.data) { cfg = r.data; paint(); } });
$('reimport').addEventListener('click', async () => { const r = await api.apps.reimport(); if (r.ok) { cfg = r.data; paint(); } });
let installed = null;
$('addApp').addEventListener('click', async () => {
  const p = $('picker');
  p.hidden = !p.hidden;
  if (p.hidden) return;
  $('pickerSearch').focus();
  if (!installed) {
    const r = await api.apps.installed();
    installed = r.ok ? r.data : [];
  }
  paintPicker();
});
$('pickerSearch').addEventListener('input', () => paintPicker());
function paintPicker() {
  const q = $('pickerSearch').value.trim().toLowerCase();
  const box = $('pickerList');
  if (!installed) return;
  const pinnedIds = new Set((cfg.pinned || []).map((p) => p.id));
  const list = installed.filter((a) => !q || a.name.toLowerCase().includes(q)).slice(0, 80);
  box.innerHTML = '';
  if (!list.length) { box.innerHTML = '<div class="hint">Nenhum app encontrado.</div>'; return; }
  for (const a of list) {
    const b = document.createElement('button');
    if (pinnedIds.has(a.id)) b.classList.add('done');
    b.innerHTML = `<span class="ph"></span><span>${esc(a.name)}</span><span class="add">${pinnedIds.has(a.id) ? 'Fixado' : 'Fixar'}</span>`;
    iconFor(a.icon).then((u) => { if (u) { const img = new Image(); img.src = u; b.querySelector('.ph')?.replaceWith(img); } });
    b.addEventListener('click', async () => {
      const r = await api.apps.addPin(a);
      if (r.ok && r.data) { cfg = r.data; paint(); paintPicker(); }
    });
    box.appendChild(b);
  }
}

// ---------- Sistema ----------
$('resetBtn').addEventListener('click', async () => { const r = await api.config.reset(); if (r.ok) { cfg = r.data; paint(); } });
$('quitBtn').addEventListener('click', () => api.quit());
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
function applyAppearance() {
  const a = cfg.appearance || 'light';
  document.body.classList.toggle('dark', a === 'dark' || (a === 'system' && darkQuery.matches));
}
darkQuery.addEventListener('change', applyAppearance);

const UPD = {
  idle: 'Procurando…',
  dev: 'Modo de teste: as atualizações funcionam no app instalado.',
  checking: 'Procurando versão nova…',
  latest: 'Você está na versão mais nova.',
  error: 'Não deu para procurar agora. Tente mais tarde.'
};
function paintUpdate(u) {
  const btn = $('updBtn');
  btn.disabled = u.state === 'checking' || u.state === 'downloading' || u.state === 'dev';
  btn.textContent = u.state === 'ready' ? 'Reiniciar e atualizar' : 'Procurar agora';
  btn.className = 'btn ' + (u.state === 'ready' ? 'primary' : 'outline');
  if (u.state === 'available') $('updText').textContent = `Versão ${u.version} encontrada. Baixando…`;
  else if (u.state === 'downloading') $('updText').textContent = `Baixando a versão nova… ${u.percent || 0}%`;
  else if (u.state === 'ready') $('updText').textContent = `Versão ${u.version} pronta. Instala quando a Barra reiniciar.`;
  else $('updText').textContent = UPD[u.state] || UPD.idle;
  btn.onclick = u.state === 'ready' ? () => api.update.install() : () => api.update.check();
}
api.on('update', paintUpdate);
api.update.get().then((r) => r.ok && paintUpdate(r.data));
api.on('accent', (a) => document.documentElement.style.setProperty('--sys', a));
api.on('config', (c) => { cfg = { ...cfg, ...c }; paint(); });
api.config.get().then((r) => { if (r.ok) { cfg = r.data; paint(); } });
