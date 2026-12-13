// Barra — núcleo da página: aparência, vidro, zonas, apps, painéis e dicas.
// Os outros itens (relógio, volume, rede, mídia, clima...) ficam em widgets.js.
(() => {
  const api = window.barra;
  const $ = (s, r = document) => r.querySelector(s);
  const I = (k) => (window.ICONS && window.ICONS[k]) || '';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const S = {
    cfg: null, wall: null, sysAccent: '#3b82f6', apps: [],
    volume: { ok: false }, mixer: [], power: { has: false }, net: { on: false }, bin: { n: 0, size: 0 },
    media: { sessions: [] }, arts: new Map(), weather: null
  };
  const bar = $('#bar');
  const pop = $('#pop');
  const popBody = $('.pop-body', pop);
  const tipEl = $('#tip');
  const zones = { left: $('[data-zone="left"]'), center: $('[data-zone="center"]'), right: $('[data-zone="right"]') };
  const ITEMS = {};      // id -> { create(), update?(el), name }
  const els = new Map(); // id -> [elementos na barra]

  // ---------- Cores ----------
  function hexRgb(h) { const n = parseInt(String(h || '#000000').slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function lumOf(rgb) { return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255; }
  function accent() { const c = S.cfg && S.cfg.accent; return c && c !== 'system' ? c : S.sysAccent; }
  const SAT = { liquid: 1.8, clear: 1.7, dark: 1.4, tinted: 1.5, solid: 1 };

  function recolor() {
    const c = S.cfg;
    if (!c) return;
    const root = document.documentElement.style;
    const rgb = hexRgb(c.tint);
    const a = c.glass === 'solid' ? 1 : c.tintAmount / 100;
    root.setProperty('--tint', `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`);
    root.setProperty('--accent', accent());
    // Texto claro ou escuro: pelo brilho do papel de parede misturado com a cor do vidro.
    const wallLum = S.wall ? S.wall.lum : 0.4;
    const lum = wallLum * (1 - a) + lumOf(rgb) * a;
    const light = c.textColor === 'light' || (c.textColor === 'auto' && lum < 0.6);
    root.setProperty('--fg', light ? '#ffffff' : '#0b0b0d');
    root.setProperty('--fg-rgb', light ? '255, 255, 255' : '11, 11, 13');
    document.body.classList.toggle('fg-light', light);
    document.body.classList.toggle('fg-dark', !light);
    // Painéis: vidro fosco escuro com texto claro, ou o contrário, sempre bem legível.
    pop.classList.toggle('light', !light);
    root.setProperty('--ptint', light ? 'rgba(20, 20, 24, 0.58)' : 'rgba(250, 250, 252, 0.66)');
  }

  // ---------- Aparência ----------
  let lastZones = '';
  let lastMode = '';
  function applyConfig(cfg) {
    const prev = S.cfg;
    S.cfg = cfg;
    const b = document.body.classList;
    b.toggle('m-full', cfg.mode === 'full');
    b.toggle('m-dock', cfg.mode === 'dock');
    for (const g of ['liquid', 'clear', 'dark', 'tinted', 'solid']) b.toggle('st-' + g, cfg.glass === g);
    b.toggle('ind-dot', cfg.indicator === 'dot');
    b.toggle('no-shadow', !cfg.shadow);
    b.toggle('magnify', !!cfg.magnify);
    const root = document.documentElement.style;
    root.setProperty('--h', cfg.height + 'px');
    root.setProperty('--icon', cfg.iconSize + 'px');
    root.setProperty('--radius', Math.min(cfg.radius, cfg.height / 2) + 'px');
    root.setProperty('--gap', (cfg.mode === 'dock' ? cfg.gap : 0) + 'px');
    root.setProperty('--shine', cfg.shine ? 1 : 0);
    Glass.setParams({ refraction: cfg.refraction, blur: cfg.blur, saturate: SAT[cfg.glass] || 1.6, style: cfg.glass });
    if (cfg.mode !== lastMode) {
      lastMode = cfg.mode;
      if (cfg.mode === 'full') { Object.values(zones).forEach((z) => Glass.unregister(z)); Glass.register(bar); }
      else { Glass.unregister(bar); Object.values(zones).forEach((z) => Glass.register(z)); }
    }
    recolor();
    const zk = JSON.stringify(cfg.zones);
    if (zk !== lastZones) { lastZones = zk; renderZones(); }
    else updateAll();
    if (prev && (prev.iconSize !== cfg.iconSize || prev.height !== cfg.height)) setTimeout(() => Glass.schedule(), 50);
    Glass.schedule(pop);
    scheduleHit();
  }

  function renderZones() {
    closePop();
    els.clear();
    let i = 0;
    for (const [name, z] of Object.entries(zones)) {
      z.querySelectorAll(':scope > :not(.g-wrap)').forEach((n) => n.remove());
      for (const id of S.cfg.zones[name] || []) {
        const def = ITEMS[id];
        if (!def) continue;
        const el = def.create();
        el.dataset.item = id;
        el.style.setProperty('--i', i++);
        z.appendChild(el);
        if (!els.has(id)) els.set(id, []);
        els.get(id).push(el);
      }
    }
    updateAll();
    Glass.schedule();
    scheduleHit();
  }
  function update(id) { const d = ITEMS[id]; if (d && d.update) for (const el of els.get(id) || []) d.update(el); }
  function updateAll() { for (const id of els.keys()) update(id); afterLayout(); }
  function afterLayout() { Glass.schedule(); scheduleHit(); }

  // ---------- Onde o mouse pode clicar (o resto da janela deixa o clique passar) ----------
  let hitRaf = 0;
  let lastHit = '';
  function scheduleHit() {
    if (hitRaf) return;
    hitRaf = requestAnimationFrame(() => {
      hitRaf = 0;
      const rects = [];
      const add = (el) => { const r = el.getBoundingClientRect(); if (r.width && r.height) rects.push({ x: Math.floor(r.left), y: Math.floor(r.top), width: Math.ceil(r.width), height: Math.ceil(r.height) }); };
      if (!bar.classList.contains('away')) {
        if (S.cfg && S.cfg.mode === 'dock') {
          for (const z of Object.values(zones)) if (z.querySelector(':scope > :not(.g-wrap)')) add(z);
          // Ícones crescidos pela lupa passam da pílula.
          document.querySelectorAll('.app').forEach((a) => { const s = parseFloat(a.style.getPropertyValue('--s') || 1); if (s > 1.01) add(a); });
        } else add(bar);
        if (!pop.hidden) add(pop);
      }
      const json = JSON.stringify(rects);
      if (json !== lastHit) { lastHit = json; api.hit(rects); }
    });
  }
  setInterval(scheduleHit, 500);
  window.addEventListener('resize', () => { Glass.schedule(); scheduleHit(); });

  // ---------- Painéis (calendário, volume, mídia, listas) ----------
  let popState = null; // { key, anchor, onClose }
  function openPop(anchor, build, opts = {}) {
    const key = opts.key || (anchor && anchor.dataset.item) || 'pop';
    if (popState && popState.key === key) { closePop(); return; }
    closePop(true);
    hideTip();
    popState = { key, anchor, onClose: opts.onClose };
    pop.hidden = false;
    pop.classList.remove('show');
    pop.style.width = (opts.width || 320) + 'px';
    popBody.innerHTML = '';
    build(popBody);
    placePop();
    if (anchor && anchor.classList) anchor.classList.add('on');
    Glass.refresh(pop);
    requestAnimationFrame(() => requestAnimationFrame(() => pop.classList.add('show')));
    api.focus(true);
    scheduleHit();
  }
  function placePop() {
    if (!popState) return;
    const w = pop.offsetWidth;
    const a = popState.anchor;
    let cx;
    if (a && a.getBoundingClientRect) { const r = a.getBoundingClientRect(); cx = r.left + r.width / 2; }
    else cx = (a && a.x) || innerWidth / 2;
    const left = Math.max(8, Math.min(innerWidth - w - 8, cx - w / 2));
    pop.style.left = left + 'px';
    pop.style.setProperty('--ox', (cx - left) + 'px');
    Glass.refresh(pop);
  }
  let closeTimer = null;
  function closePop(instant) {
    if (!popState) return;
    const st = popState;
    popState = null;
    if (st.anchor && st.anchor.classList) st.anchor.classList.remove('on');
    if (st.onClose) { try { st.onClose(); } catch { /* nada */ } }
    pop.classList.remove('show');
    clearTimeout(closeTimer);
    const done = () => { if (!popState) { pop.hidden = true; popBody.innerHTML = ''; scheduleHit(); } };
    if (instant) done(); else closeTimer = setTimeout(done, 200);
    api.focus(false);
  }
  api.on('bar:blur', () => closePop());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePop(); });
  new ResizeObserver(() => { if (popState) placePop(); scheduleHit(); }).observe(pop);

  // ---------- Dicas ----------
  let tipTimer = null;
  function showTip(el, text, delay = 450) {
    clearTimeout(tipTimer);
    if (!text) return hideTip();
    tipTimer = setTimeout(() => {
      if (popState || !el.isConnected) return;
      tipEl.textContent = text;
      const r = el.getBoundingClientRect();
      const w = tipEl.offsetWidth;
      tipEl.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px';
      tipEl.classList.add('show');
    }, tipEl.classList.contains('show') ? 0 : delay);
  }
  function hideTip() { clearTimeout(tipTimer); tipEl.classList.remove('show'); }
  function tipFor(el, getText) {
    el.addEventListener('mouseenter', () => showTip(el, typeof getText === 'function' ? getText() : getText));
    el.addEventListener('mouseleave', hideTip);
    el.addEventListener('mousedown', hideTip);
  }

  // ---------- Ícones dos apps ----------
  const iconCache = new Map();
  function iconFor(target) {
    if (!target) return Promise.resolve(null);
    if (!iconCache.has(target)) iconCache.set(target, api.icon(target).then((r) => (r.ok ? r.data : null)).catch(() => null));
    return iconCache.get(target);
  }

  // ---------- Botão simples ----------
  function button(cls, html, onClick, tip) {
    const b = document.createElement('button');
    b.className = 'it ' + cls;
    b.innerHTML = html;
    if (onClick) b.addEventListener('click', onClick);
    if (tip) tipFor(b, tip);
    return b;
  }

  // ---------- Menu (lista de ações) ----------
  function menu(body, items) {
    const m = document.createElement('div');
    m.className = 'menu';
    for (const it of items) {
      if (it === '-') { m.insertAdjacentHTML('beforeend', '<div class="line"></div>'); continue; }
      if (it.header) { m.insertAdjacentHTML('beforeend', `<div class="hd">${esc(it.header)}</div>`); continue; }
      const b = document.createElement('button');
      b.className = 'mi' + (it.danger ? ' danger' : '') + (it.cur ? ' cur' : '');
      b.innerHTML = `${it.img ? `<img src="${esc(it.img)}" alt="">` : (it.icon ? I(it.icon) : '')}<span class="lbl">${esc(it.label)}</span>` + (it.onX ? `<span class="x" title="Fechar">${I('closeLine')}</span>` : '');
      b.addEventListener('click', (e) => {
        if (it.onX && e.target.closest('.x')) { it.onX(); return; }
        if (!it.keep) closePop();
        it.onClick && it.onClick();
      });
      m.appendChild(b);
    }
    body.appendChild(m);
    return m;
  }

  // ---------- Apps (fixados + janelas abertas) ----------
  const appEls = new Map(); // key -> botão
  const launching = new Map(); // key -> timer
  let appsBox = null;
  let dragging = null;

  ITEMS.apps = {
    name: 'Apps',
    create() {
      const box = document.createElement('div');
      box.className = 'apps';
      appsBox = box;
      appEls.clear();
      return box;
    },
    update(box) { renderApps(box); }
  };

  function groupByKey(k) { return S.apps.find((g) => g.key === k); }

  function makeApp(g) {
    const b = document.createElement('button');
    b.className = 'it app new';
    b.dataset.key = g.key;
    b.innerHTML = '<span class="ph"></span><span class="ind"></span><span class="count"></span>';
    iconFor(g.icon).then((url) => {
      if (!url) return;
      const img = new Image();
      img.alt = '';
      img.src = url;
      const ph = b.querySelector('.ph');
      if (ph) ph.replaceWith(img);
    });
    setTimeout(() => b.classList.remove('new'), 500);
    b.addEventListener('click', (e) => { if (b._dragged) { b._dragged = false; return; } clickApp(b.dataset.key, b, e); });
    b.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); launchApp(b.dataset.key, b); } });
    b.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); appMenu(b.dataset.key, b); });
    tipFor(b, () => {
      const gg = groupByKey(b.dataset.key);
      if (!gg) return '';
      if (gg.windows.length === 1 && gg.windows[0].t && gg.windows[0].t !== gg.name) return `${gg.name} — ${gg.windows[0].t}`;
      if (gg.windows.length > 1) return `${gg.name} · ${gg.windows.length} janelas`;
      return gg.name;
    });
    b.addEventListener('pointerdown', (e) => startDrag(e, b));
    return b;
  }

  function renderApps(box) {
    if (!box) return;
    const seen = new Set();
    let prev = null;
    for (const g of S.apps) {
      seen.add(g.key);
      let b = appEls.get(g.key);
      if (!b || !b.isConnected || b.parentNode !== box) { b = makeApp(g); appEls.set(g.key, b); }
      const running = g.windows.length > 0;
      b.classList.toggle('running', running);
      b.classList.toggle('active', !!g.active);
      b.classList.toggle('multi', g.windows.length > 1);
      b.classList.toggle('pinned', !!g.pinned);
      b.querySelector('.count').textContent = g.windows.length > 1 ? String(g.windows.length) : '';
      if (running && launching.has(g.key)) { clearTimeout(launching.get(g.key)); launching.delete(g.key); b.classList.remove('launching'); }
      if (dragging && dragging.el === b) { prev = b; continue; }
      const want = prev ? prev.nextSibling : box.firstChild;
      if (want !== b) box.insertBefore(b, want);
      prev = b;
    }
    for (const [k, b] of appEls) {
      if (seen.has(k)) continue;
      appEls.delete(k);
      b.classList.add('out');
      setTimeout(() => { b.remove(); afterLayout(); }, 260);
    }
    afterLayout();
  }

  function launchApp(key, b) {
    api.apps.launch(key);
    if (!b) return;
    b.classList.add('launching');
    clearTimeout(launching.get(key));
    launching.set(key, setTimeout(() => { b.classList.remove('launching'); launching.delete(key); }, 6000));
  }

  function clickApp(key, b) {
    const g = groupByKey(key);
    if (!g) return;
    hideTip();
    if (!g.windows.length) { launchApp(key, b); return; }
    if (g.windows.length === 1) {
      const w = g.windows[0];
      if (w.active && !w.m) api.win.minimize(w.h); else api.win.activate(w.h);
      return;
    }
    windowList(key, b);
  }

  function windowList(key, b) {
    openPop(b, (body) => {
      const g = groupByKey(key);
      if (!g) return;
      iconFor(g.icon).then((img) => {
        menu(body, [
          { header: g.name },
          ...g.windows.map((w) => ({
            label: w.t || g.name, img, cur: w.active,
            onClick: () => api.win.activate(w.h),
            onX: () => { api.win.close(w.h); setTimeout(closePop, 150); }
          })),
          '-',
          { label: 'Abrir nova janela', icon: 'addCircle', onClick: () => launchApp(key, b) }
        ]);
        placePop();
      });
    }, { key: 'win:' + key, width: 300 });
  }

  function appMenu(key, b) {
    const g = groupByKey(key);
    if (!g) return;
    openPop(b, (body) => {
      const items = [{ header: g.name }];
      items.push({ label: g.windows.length ? 'Abrir nova janela' : 'Abrir', icon: 'addCircle', onClick: () => launchApp(key, b) });
      if (g.pinned) items.push({ label: 'Tirar da barra', icon: 'unpin', onClick: () => api.apps.unpin(key) });
      else if (g.windows.length) items.push({ label: 'Fixar na barra', icon: 'pin', onClick: () => api.apps.pin(key) });
      if (g.windows.length === 1) items.push('-', { label: 'Fechar janela', icon: 'closeLine', danger: true, onClick: () => api.win.close(g.windows[0].h) });
      if (g.windows.length > 1) items.push('-', { label: `Fechar todas as janelas (${g.windows.length})`, icon: 'closeLine', danger: true, onClick: () => g.windows.forEach((w) => api.win.close(w.h)) });
      menu(body, items);
    }, { key: 'menu:' + key, width: 250 });
  }

  // Arrastar para reorganizar os apps fixados.
  function startDrag(e, b) {
    if (e.button !== 0 || !b.classList.contains('pinned')) return;
    const startX = e.clientX;
    const grab = e.clientX - b.getBoundingClientRect().left;
    let active = false;
    const move = (ev) => {
      if (!active) {
        if (Math.abs(ev.clientX - startX) < 6) return;
        active = true;
        dragging = { el: b };
        b.classList.add('dragging');
        hideTip();
        try { b.setPointerCapture(e.pointerId); } catch { /* sem captura */ }
      }
      const box = b.parentNode;
      const boxLeft = box.getBoundingClientRect().left;
      const x = ev.clientX - boxLeft - grab;
      b.style.transform = `translateX(${x - b.offsetLeft}px)`;
      // Troca de lugar com o vizinho quando passa do meio dele (só entre os fixados).
      const pins = [...box.querySelectorAll('.app.pinned')].filter((n) => n !== b);
      const center = x + b.offsetWidth / 2;
      let target = null;
      for (const n of pins) { if (center < n.offsetLeft + n.offsetWidth / 2) { target = n; break; } }
      if (target && target !== b.nextSibling) box.insertBefore(b, target);
      else if (!target) { const last = pins[pins.length - 1]; if (last && last.nextSibling !== b) box.insertBefore(b, last.nextSibling); }
      b.style.transform = `translateX(${x - b.offsetLeft}px)`;
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (!active) return;
      b._dragged = true;
      b.classList.remove('dragging');
      b.style.transform = '';
      dragging = null;
      const ids = [...b.parentNode.querySelectorAll('.app.pinned')].map((n) => n.dataset.key);
      api.apps.reorder(ids);
      setTimeout(() => { b._dragged = false; }, 50);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  // Doca: ícones crescem perto do mouse.
  let mag = null;
  function magnifyMove(e) {
    if (!S.cfg || S.cfg.mode !== 'dock' || !S.cfg.magnify || dragging) return;
    const zone = e.target.closest && e.target.closest('.zone');
    const list = zone ? [...zone.querySelectorAll('.app')] : [];
    if (!list.length) { magnifyReset(); return; }
    if (!mag || mag.zone !== zone) {
      magnifyReset();
      const zr = zone.getBoundingClientRect();
      mag = { zone, cx: zr.left + zr.width / 2, items: list.map((el) => { const r = el.getBoundingClientRect(); return { el, c: r.left + r.width / 2 - (zr.left + zr.width / 2) }; }) };
    }
    const zr = zone.getBoundingClientRect();
    const px = e.clientX - (zr.left + zr.width / 2);
    const sigma = S.cfg.iconSize * 1.35;
    for (const it of mag.items) {
      const d = px - it.c;
      const s = 1 + 0.55 * Math.exp(-(d * d) / (2 * sigma * sigma));
      it.el.style.setProperty('--s', s.toFixed(3));
    }
    scheduleHit();
  }
  function magnifyReset() {
    if (!mag) return;
    mag.items.forEach((it) => it.el.style.setProperty('--s', '1'));
    mag = null;
    setTimeout(() => { Glass.schedule(); scheduleHit(); }, 200);
  }
  document.addEventListener('mousemove', (e) => {
    if (e.target.closest && e.target.closest('.zone')) magnifyMove(e);
    else magnifyReset();
  });
  document.addEventListener('mouseleave', magnifyReset);

  // Clique com o botão direito num lugar vazio da barra.
  bar.addEventListener('contextmenu', (e) => {
    if (e.target.closest('.it')) return;
    e.preventDefault();
    openPop({ x: e.clientX }, (body) => menu(body, [
      { label: 'Configurações da Barra', icon: 'settings', onClick: () => api.settings.open() },
      { label: 'Gerenciador de Tarefas', icon: 'cpu', onClick: () => api.shell.open('taskmgr') },
      '-',
      { label: 'Voltar para a barra do Windows', icon: 'undo', onClick: () => api.config.set({ enabled: false }) }
    ]), { key: 'barmenu', width: 270 });
  });

  // ---------- Dados que chegam do app ----------
  api.on('config', (c) => applyConfig(c));
  api.on('accent', (a) => { S.sysAccent = a || S.sysAccent; recolor(); });
  api.on('wall', (w) => { S.wall = w; Glass.setWall(w); recolor(); revealOnce(); });
  api.on('apps', (list) => { S.apps = Array.isArray(list) ? list : []; update('apps'); if (popState && popState.key.startsWith('win:')) { const g = groupByKey(popState.key.slice(4)); if (!g || g.windows.length < 2) closePop(); } });
  api.on('away', (on) => { bar.classList.toggle('away', !!on); if (on) closePop(true); scheduleHit(); });

  let revealed = false;
  function revealOnce() {
    if (revealed || !S.cfg) return;
    revealed = true;
    requestAnimationFrame(() => requestAnimationFrame(() => { bar.classList.remove('intro'); setTimeout(afterLayout, 500); }));
  }
  setTimeout(revealOnce, 1500); // sem papel de parede (cor sólida) também aparece

  // Sinal de vida: a cada segundo, depois de um quadro desenhado de verdade, conta ao app se a
  // barra está montada e com tamanho. O app só esconde a barra do Windows com este sinal em dia.
  setInterval(() => requestAnimationFrame(() => {
    const r = bar.getBoundingClientRect();
    const filled = [...bar.querySelectorAll('.zone')].some((z) => z.childElementCount > 0);
    api.alive(revealed && r.height > 8 && r.width > 40 && filled);
  }), 1000);

  api.config.get().then((r) => { if (r.ok) applyConfig(r.data); });

  // widgets.js chama isto quando termina de carregar (os itens dele ainda não existiam no primeiro desenho).
  function rerender() { lastZones = ''; if (S.cfg) applyConfig(S.cfg); }
  window.Bar = { rerender, api, S, I, esc, ITEMS, els, update, afterLayout, openPop, closePop, placePop, menu, button, tipFor, showTip, hideTip, iconFor, scheduleHit, isOpen: (k) => !!popState && popState.key === k };
})();
