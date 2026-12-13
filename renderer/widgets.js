// Itens e widgets ("plugins") da Barra. Cada um se registra em Bar.ITEMS com:
//   create() -> elemento na barra; update(el) -> redesenha com os dados atuais.
(() => {
  const { api, S, I, esc, ITEMS, update, openPop, closePop, placePop, menu, button, tipFor, iconFor, isOpen, afterLayout } = window.Bar;
  const pct = (v) => Math.max(0, Math.min(100, Math.round(v)));
  const fmtBytes = (n) => { const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; n = Number(n) || 0; while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; } return `${n.toFixed(n >= 10 || i === 0 ? 0 : 1)} ${u[i]}`; };
  const sliderPaint = (s) => s.style.setProperty('--p', ((s.value - s.min) / (s.max - s.min)) * 100 + '%');

  // ---------- Iniciar ----------
  const WIN4 = `<svg class="win4" viewBox="0 0 24 24"><defs><linearGradient id="w4" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7dd3fc"/><stop offset="1" stop-color="var(--accent)"/></linearGradient></defs>
    <rect x="2" y="2" width="9.3" height="9.3" rx="2.2" fill="url(#w4)"/><rect x="12.7" y="2" width="9.3" height="9.3" rx="2.2" fill="url(#w4)"/>
    <rect x="2" y="12.7" width="9.3" height="9.3" rx="2.2" fill="url(#w4)"/><rect x="12.7" y="12.7" width="9.3" height="9.3" rx="2.2" fill="url(#w4)"/></svg>`;
  const ORB = `<svg class="win4" viewBox="0 0 24 24"><defs><radialGradient id="orb" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#fff" stop-opacity="0.95"/><stop offset="0.35" stop-color="var(--accent)"/><stop offset="1" stop-color="#0b1020"/></radialGradient></defs><circle cx="12" cy="12" r="10" fill="url(#orb)"/><ellipse cx="12" cy="7.2" rx="6" ry="3" fill="#fff" opacity="0.35"/></svg>`;
  function startIcon() {
    const k = S.cfg && S.cfg.startIcon;
    if (k === 'logo') return I('logo');
    if (k === 'grid') return I('grid');
    if (k === 'circle') return ORB;
    return WIN4;
  }
  ITEMS.start = {
    name: 'Iniciar',
    create() {
      const b = button('start', startIcon(), () => api.shell.keys('start'), 'Iniciar');
      b.addEventListener('contextmenu', (e) => {
        e.preventDefault(); e.stopPropagation();
        openPop(b, (body) => menu(body, [
          { label: 'Configurações da Barra', icon: 'settings', onClick: () => api.settings.open() },
          { label: 'Configurações do Windows', icon: 'settingsBold', onClick: () => api.shell.keys('settings') },
          { label: 'Explorador de Arquivos', icon: 'folder', onClick: () => api.shell.keys('explorer') },
          { label: 'Gerenciador de Tarefas', icon: 'cpu', onClick: () => api.shell.open('taskmgr') },
          '-',
          { label: 'Voltar para a barra do Windows', icon: 'undo', onClick: () => api.config.set({ enabled: false }) }
        ]), { key: 'startmenu', width: 260 });
      });
      return b;
    },
    update(el) { const k = S.cfg.startIcon; if (el.dataset.icon !== k) { el.dataset.icon = k; el.innerHTML = startIcon(); } }
  };

  ITEMS.search = { name: 'Pesquisar', create: () => button('search', I('search'), () => api.shell.keys('search'), 'Pesquisar') };
  ITEMS.taskview = { name: 'Visão de tarefas', create: () => button('taskview', I('taskview'), () => api.shell.keys('taskview'), 'Visão de tarefas') };
  ITEMS.tray = { name: 'Ícones ocultos', create: () => button('tray', I('up'), () => api.shell.tray(), 'Mostrar ícones ocultos') };
  ITEMS.desktop = { name: 'Mostrar área de trabalho', create: () => button('desktop', I('desktop'), () => api.shell.keys('desktop'), 'Mostrar área de trabalho') };
  ITEMS.sep = { name: 'Separador', create() { const d = document.createElement('div'); d.className = 'sep'; return d; } };

  // ---------- Relógio e calendário ----------
  const fmtTime = (d, sec) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: sec ? '2-digit' : undefined });
  const fmtDate = (d) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  ITEMS.clock = {
    name: 'Relógio',
    create() {
      const b = button('clock', '<span class="t"></span><span class="d"></span>', () => calendar(b), () => new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
      return b;
    },
    update(el) {
      const now = new Date();
      el.classList.toggle('one', !S.cfg.clockDate);
      el.querySelector('.t').textContent = fmtTime(now, S.cfg.clockSeconds);
      el.querySelector('.d').textContent = fmtDate(now);
    }
  };
  let lastTick = '';
  setInterval(() => {
    const now = new Date();
    const k = S.cfg && S.cfg.clockSeconds ? now.getSeconds() : now.getMinutes();
    if (String(k) !== lastTick) { lastTick = String(k); update('clock'); }
    if (isOpen('clock')) { const t = document.querySelector('.cal-time'); if (t) t.textContent = fmtTime(now, true); }
  }, 250);

  function calendar(anchor) {
    let view = new Date(); view.setDate(1);
    openPop(anchor, (body) => {
      const now = new Date();
      body.innerHTML = `<div class="cal-time">${fmtTime(now, true)}</div>
        <div class="cal-date">${esc(now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</div>
        <div class="cal-head"><b class="m"></b><div class="row"><button class="ibtn prev">${I('left')}</button><button class="ibtn next">${I('right')}</button></div></div>
        <div class="cal-grid"></div>
        <div class="btns"><button class="btn notif">${I('bell')} Notificações</button><button class="btn date">${I('settings')} Data e hora</button></div>`;
      const grid = body.querySelector('.cal-grid');
      const paint = () => {
        body.querySelector('.m').textContent = view.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
        const wd = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
        let html = wd.map((d) => `<div class="wd">${d}</div>`).join('');
        const first = new Date(view.getFullYear(), view.getMonth(), 1);
        const start = new Date(first); start.setDate(1 - first.getDay());
        for (let i = 0; i < 42; i++) {
          const d = new Date(start); d.setDate(start.getDate() + i);
          const cls = ['d'];
          if (d.getMonth() !== view.getMonth()) cls.push('other');
          if (d.toDateString() === now.toDateString()) cls.push('today');
          html += `<div class="${cls.join(' ')}">${d.getDate()}</div>`;
        }
        grid.innerHTML = html;
      };
      paint();
      body.querySelector('.prev').onclick = () => { view.setMonth(view.getMonth() - 1); paint(); };
      body.querySelector('.next').onclick = () => { view.setMonth(view.getMonth() + 1); paint(); };
      body.querySelector('.notif').onclick = () => { closePop(); api.shell.keys('notif'); };
      body.querySelector('.date').onclick = () => { closePop(); api.shell.open('date'); };
      body.addEventListener('wheel', (e) => { view.setMonth(view.getMonth() + (e.deltaY > 0 ? 1 : -1)); paint(); }, { passive: true });
    }, { key: 'clock', width: 330 });
  }

  // ---------- Volume e mixer ----------
  function volIcon(v) {
    if (!v || !v.ok) return I('vol0');
    if (v.m || v.v === 0) return I('vol0');
    return v.v < 34 ? I('vol1') : v.v < 67 ? I('vol2') : I('vol3');
  }
  ITEMS.volume = {
    name: 'Volume',
    create() {
      const b = button('volume', '', () => volumePanel(b), () => (S.volume.ok ? `Volume: ${S.volume.m ? 'sem som' : S.volume.v + '%'}` : 'Volume'));
      // Rodinha do mouse em cima do ícone muda o volume (sem tocar som nenhum).
      b.addEventListener('wheel', (e) => {
        if (!S.volume.ok) return;
        const v = pct(S.volume.v + (e.deltaY < 0 ? 2 : -2));
        S.volume = { ...S.volume, v, m: v === 0 ? S.volume.m : false };
        api.vol.set(v);
        update('volume');
        if (window.Bar.isOpen('volume')) syncVolPanel();
      }, { passive: true });
      return b;
    },
    update(el) { const k = S.volume.ok ? `${S.volume.m}|${S.volume.v < 34 ? 1 : S.volume.v < 67 ? 2 : 3}|${S.volume.v === 0}` : 'x'; if (el.dataset.k !== k) { el.dataset.k = k; el.innerHTML = volIcon(S.volume); } }
  };
  let volDrag = false;
  function syncVolPanel() {
    const s = document.querySelector('.pop .vol-slider');
    if (!s || volDrag) return;
    s.value = S.volume.v || 0; sliderPaint(s);
    const n = document.querySelector('.pop .vol-num'); if (n) n.textContent = (S.volume.v || 0) + '%';
    const m = document.querySelector('.pop .vol-mute'); if (m) m.innerHTML = volIcon(S.volume);
    const d = document.querySelector('.pop .vol-dev'); if (d) d.textContent = S.volume.d || 'Saída de som';
  }
  function volumePanel(anchor) {
    openPop(anchor, (body) => {
      body.innerHTML = `<div class="row between"><div><h3>Volume</h3><div class="sub vol-dev"></div></div><b class="vol-num"></b></div>
        <div class="row" style="margin-top:10px"><button class="ibtn vol-mute" title="Sem som"></button><input class="slider vol-slider" type="range" min="0" max="100" step="1"></div>
        <div class="mix-title">Som de cada app</div><div class="mix"><div class="sub">Nenhum app fazendo som agora.</div></div>
        <div class="btns"><button class="btn snd">${I('settings')} Configurações de som</button><button class="btn quick">${I('tuning')} Configurações rápidas</button></div>`;
      const s = body.querySelector('.vol-slider');
      s.addEventListener('input', () => { volDrag = true; sliderPaint(s); body.querySelector('.vol-num').textContent = s.value + '%'; S.volume = { ...S.volume, v: Number(s.value), m: false }; api.vol.set(Number(s.value)); update('volume'); });
      s.addEventListener('change', () => { volDrag = false; });
      body.querySelector('.vol-mute').onclick = () => { S.volume = { ...S.volume, m: !S.volume.m }; api.vol.mute(S.volume.m); update('volume'); syncVolPanel(); };
      body.querySelector('.snd').onclick = () => { closePop(); api.shell.open('sound'); };
      body.querySelector('.quick').onclick = () => { closePop(); api.shell.keys('quick'); };
      syncVolPanel();
      paintMixer();
      api.vol.mixer(true);
    }, { key: 'volume', width: 340, onClose: () => api.vol.mixer(false) });
  }
  const mixDrag = new Set();
  function paintMixer() {
    const box = document.querySelector('.pop .mix');
    if (!box) return;
    const list = S.mixer.filter((a) => a.on || a.m);
    if (!list.length) { if (!box.querySelector('.sub')) box.innerHTML = '<div class="sub">Nenhum app fazendo som agora.</div>'; return; }
    box.querySelector('.sub')?.remove();
    const keep = new Set();
    for (const a of list) {
      keep.add(String(a.pid));
      let row = box.querySelector(`[data-pid="${a.pid}"]`);
      if (!row) {
        row = document.createElement('div');
        row.className = 'ma';
        row.dataset.pid = a.pid;
        row.innerHTML = `<span class="ph"></span><span class="nm"></span><button class="ibtn mute"></button><input class="slider" type="range" min="0" max="100" step="1">`;
        const s = row.querySelector('.slider');
        s.addEventListener('input', () => { mixDrag.add(a.pid); sliderPaint(s); api.vol.app(a.pid, Number(s.value)); });
        s.addEventListener('change', () => mixDrag.delete(a.pid));
        row.querySelector('.mute').onclick = () => { const cur = S.mixer.find((x) => x.pid === a.pid); api.vol.appMute(a.pid, !(cur && cur.m)); };
        if (a.e) iconFor(a.e).then((url) => { if (url) { const img = new Image(); img.src = url; row.querySelector('.ph')?.replaceWith(img); } });
        box.appendChild(row);
      }
      row.querySelector('.nm').textContent = a.n || 'App';
      row.querySelector('.nm').title = a.n || '';
      row.querySelector('.mute').innerHTML = a.m ? I('vol0') : I('vol2');
      const s = row.querySelector('.slider');
      if (!mixDrag.has(a.pid)) { s.value = a.v; sliderPaint(s); }
    }
    box.querySelectorAll('.ma').forEach((r) => { if (!keep.has(r.dataset.pid)) r.remove(); });
  }

  // ---------- Rede ----------
  function netIcon(n) {
    if (!n || !n.on) return I('wifiOff');
    if (!n.wifi) return n.lvl === 3 ? I('ethernet') : I('global');
    return [I('wifi0'), I('wifi1'), I('wifi1'), I('wifi2'), I('wifi3'), I('wifi3')][Math.max(0, Math.min(5, n.bars || 0))];
  }
  const netText = (n) => (!n || !n.on ? 'Sem conexão' : n.lvl === 3 ? `Conectado${n.name ? ' a ' + n.name : ''}` : `${n.name || 'Rede'} — sem internet`);
  ITEMS.network = {
    name: 'Rede',
    create() { return button('network', '', (e) => netPanel(e.currentTarget), () => netText(S.net)); },
    update(el) { const k = JSON.stringify([S.net.on, S.net.wifi, S.net.bars, S.net.lvl]); if (el.dataset.k !== k) { el.dataset.k = k; el.innerHTML = netIcon(S.net); } }
  };
  function netPanel(anchor) {
    openPop(anchor, (body) => {
      const n = S.net;
      body.innerHTML = `<div class="row"><span class="ibtn big">${netIcon(n)}</span><div><h3>${esc(n.on ? (n.name || 'Rede') : 'Sem conexão')}</h3>
        <div class="sub">${esc(!n.on ? 'O computador não está conectado.' : n.lvl === 3 ? (n.wifi ? `Wi-Fi · sinal ${n.bars || 0} de 5` : 'Cabo de rede') + ' · com internet' : 'Conectado, mas sem internet')}</div></div></div>
        <div class="btns"><button class="btn wifi">${I('wifi3')} Wi-Fi e rede</button><button class="btn quick">${I('tuning')} Configurações rápidas</button></div>`;
      body.querySelector('.wifi').onclick = () => { closePop(); api.shell.open('wifi'); };
      body.querySelector('.quick').onclick = () => { closePop(); api.shell.keys('quick'); };
    }, { key: 'network', width: 330 });
  }

  // ---------- Bateria ----------
  function batIcon(p) {
    if (p.ac && (p.chg || p.pct < 100)) return I('batCharge');
    return p.pct > 60 ? I('bat') : p.pct > 20 ? I('batHalf') : I('batLow');
  }
  ITEMS.battery = {
    name: 'Bateria',
    create() { return button('battery', '', (e) => batPanel(e.currentTarget), () => (S.power.has ? `Bateria: ${S.power.pct}%${S.power.ac ? ' (carregando)' : ''}` : 'Sem bateria')); },
    update(el) {
      el.style.display = S.power.has ? '' : 'none';
      if (S.power.has) el.innerHTML = `${batIcon(S.power)}<span class="txt">${S.power.pct}%</span>`;
    }
  };
  function batPanel(anchor) {
    openPop(anchor, (body) => {
      const p = S.power;
      const left = p.secs > 0 ? `${Math.floor(p.secs / 3600)} h ${Math.round((p.secs % 3600) / 60)} min restantes` : (p.ac ? 'Ligado na tomada' : '');
      body.innerHTML = `<div class="row"><span class="big-num">${p.pct}%</span><div><h3>${p.ac ? 'Carregando' : 'Na bateria'}</h3><div class="sub">${esc(left)}${p.saver ? ' · economia de energia ligada' : ''}</div></div></div>
        <div class="stat"><div class="bar"><i style="width:${p.pct}%"></i></div></div>
        <div class="btns"><button class="btn pw">${I('power')} Energia e bateria</button></div>`;
      body.querySelector('.pw').onclick = () => { closePop(); api.shell.open('power'); };
    }, { key: 'battery', width: 300 });
  }

  // ---------- Mídia (o que está tocando) ----------
  function pickSession() {
    const list = (S.media && S.media.sessions) || [];
    if (!list.length) return null;
    return list.find((s) => s.status === 4) || list.find((s) => s.id === S.media.current) || list[0];
  }
  ITEMS.media = {
    name: 'Música tocando',
    create() {
      const b = document.createElement('div');
      b.className = 'it media none';
      b.innerHTML = `<span class="art"></span><span class="meta"><b></b><span></span></span><span class="bars"><i></i><i></i><i></i></span><button class="pp"></button>`;
      b.addEventListener('click', (e) => { if (e.target.closest('.pp')) return; mediaPanel(b); });
      b.querySelector('.pp').addEventListener('click', () => { const s = pickSession(); if (s) api.media.cmd('toggle', s.id); });
      return b;
    },
    update(el) {
      const s = pickSession();
      el.classList.toggle('none', !s || !s.title);
      if (!s || !s.title) { afterLayout(); return; }
      el.classList.toggle('paused', s.status !== 4);
      el.querySelector('.meta b').textContent = s.title;
      el.querySelector('.meta span').textContent = s.artist || '';
      const art = S.arts.get(s.id);
      const box = el.querySelector('.art');
      if (art && art.url && art.rev === s.art) { box.style.backgroundImage = `url("${art.url}")`; box.innerHTML = ''; }
      else { box.style.backgroundImage = ''; box.innerHTML = I('music'); }
      el.querySelector('.pp').innerHTML = s.status === 4 ? I('pause') : I('play');
      afterLayout();
    }
  };
  const fmtSec = (t) => { t = Math.max(0, Math.floor(t || 0)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  function posOf(s) {
    if (!s) return 0;
    let p = s.position || 0;
    if (s.status === 4 && s.updated) p += (Date.now() - s.updated) / 1000;
    return Math.min(p, s.duration || p);
  }
  function mediaPanel(anchor) {
    openPop(anchor, (body) => {
      body.innerHTML = `<div class="mp"><div class="big"></div><div class="info"><b></b><span></span><small></small></div></div>
        <div class="prog"><div class="track"><i></i></div><div class="times"><span class="a">0:00</span><span class="b">0:00</span></div></div>
        <div class="ctrls"><button class="ibtn prev">${I('prev')}</button><button class="ibtn big pp"></button><button class="ibtn next">${I('next')}</button><button class="ibtn open" title="Abrir o player">${I('open')}</button></div>`;
      body.querySelector('.prev').onclick = () => { const s = pickSession(); if (s) api.media.cmd('prev', s.id); };
      body.querySelector('.next').onclick = () => { const s = pickSession(); if (s) api.media.cmd('next', s.id); };
      body.querySelector('.pp').onclick = () => { const s = pickSession(); if (s) api.media.cmd('toggle', s.id); };
      body.querySelector('.open').onclick = () => { const s = pickSession(); if (s) { api.media.focus(s.id); closePop(); } };
      body.querySelector('.track').onclick = (e) => {
        const s = pickSession(); if (!s || !s.canSeek || !s.duration) return;
        const r = e.currentTarget.getBoundingClientRect();
        api.media.cmd('seek', s.id, ((e.clientX - r.left) / r.width) * s.duration);
      };
      paintMediaPanel();
    }, { key: 'media', width: 360 });
  }
  function paintMediaPanel() {
    const body = document.querySelector('.pop .mp');
    if (!body) return;
    const root = body.parentNode;
    const s = pickSession();
    if (!s) { closePop(); return; }
    const art = S.arts.get(s.id);
    const big = root.querySelector('.big');
    if (art && art.url) { big.style.backgroundImage = `url("${art.url}")`; big.innerHTML = ''; } else { big.style.backgroundImage = ''; big.innerHTML = I('music'); }
    root.querySelector('.info b').textContent = s.title || 'Nada tocando';
    root.querySelector('.info span').textContent = s.artist || '';
    root.querySelector('.info small').textContent = playerName(s.id);
    root.querySelector('.pp').innerHTML = s.status === 4 ? I('pause') : I('play');
    const p = posOf(s);
    root.querySelector('.track i').style.width = s.duration ? (p / s.duration) * 100 + '%' : '0';
    root.querySelector('.times .a').textContent = fmtSec(p);
    root.querySelector('.times .b').textContent = fmtSec(s.duration);
  }
  function playerName(id) {
    const s = String(id || '').toLowerCase();
    if (s.includes('spotify')) return 'Spotify';
    if (s.includes('chrome')) return 'Google Chrome';
    if (s.includes('msedge')) return 'Microsoft Edge';
    if (s.includes('firefox')) return 'Firefox';
    if (s.includes('opera')) return 'Opera';
    if (s.includes('brave')) return 'Brave';
    if (s.includes('zune') || s.includes('media')) return 'Media Player';
    return String(id || '').replace(/\.exe$/i, '').split('!')[0].split('.').pop();
  }
  setInterval(() => { if (isOpen('media')) paintMediaPanel(); }, 500);

  // ---------- Processador e memória ----------
  let sys = null;
  let sysTimer = null;
  async function pollSys() {
    clearTimeout(sysTimer);
    const visible = (window.Bar.els.get('cpu') || []).length > 0 || isOpen('cpu');
    if (visible) {
      const r = await api.sysStats();
      if (r.ok) { sys = r.data; update('cpu'); if (isOpen('cpu')) paintSys(); }
    }
    sysTimer = setTimeout(pollSys, 2000);
  }
  pollSys();
  const memPct = () => (sys ? pct(((sys.totalMem - sys.freeMem) / sys.totalMem) * 100) : 0);
  ITEMS.cpu = {
    name: 'Processador e memória',
    create() {
      return button('cpu', `<div class="g"><span class="c">CPU 0%</span><div class="meter"><i class="mc"></i></div></div><div class="g"><span class="r">RAM 0%</span><div class="meter"><i class="mr"></i></div></div>`,
        (e) => openPop(e.currentTarget, (body) => { body.innerHTML = '<h3>Desempenho</h3><div class="sub sysname"></div><div class="sysbox"></div><div class="btns"><button class="btn tm">' + I('cpu') + ' Gerenciador de Tarefas</button></div>'; body.querySelector('.tm').onclick = () => { closePop(); api.shell.open('taskmgr'); }; paintSys(); }, { key: 'cpu', width: 320 }),
        'Processador e memória');
    },
    update(el) {
      if (!sys) return;
      el.querySelector('.c').textContent = `CPU ${sys.cpu}%`;
      el.querySelector('.r').textContent = `RAM ${memPct()}%`;
      el.querySelector('.mc').style.width = sys.cpu + '%';
      el.querySelector('.mr').style.width = memPct() + '%';
    }
  };
  function paintSys() {
    const box = document.querySelector('.pop .sysbox');
    if (!box || !sys) return;
    const used = sys.totalMem - sys.freeMem;
    const dk = sys.disk ? pct(((sys.disk.total - sys.disk.free) / sys.disk.total) * 100) : 0;
    document.querySelector('.pop .sysname').textContent = `${sys.cpuName} · ${sys.cores} núcleos · ligado há ${Math.floor(sys.uptime / 3600)} h`;
    box.innerHTML = `
      <div class="stat"><div class="row"><span>${I('cpu')} Processador</span><b>${sys.cpu}%</b></div><div class="bar"><i style="width:${sys.cpu}%"></i></div></div>
      <div class="stat"><div class="row"><span>Memória</span><b>${fmtBytes(used)} de ${fmtBytes(sys.totalMem)}</b></div><div class="bar"><i style="width:${memPct()}%"></i></div></div>
      ${sys.disk ? `<div class="stat"><div class="row"><span>Disco do sistema</span><b>${fmtBytes(sys.disk.free)} livres</b></div><div class="bar"><i style="width:${dk}%"></i></div></div>` : ''}`;
    box.querySelectorAll('.row span svg').forEach((s) => s.remove());
  }

  // ---------- Clima ----------
  function wx(code, day = true) {
    const c = Number(code);
    if (c === 0) return { i: day ? 'sun' : 'moon', t: 'Céu limpo' };
    if (c <= 2) return { i: day ? 'cloudSun' : 'cloudMoon', t: 'Poucas nuvens' };
    if (c === 3) return { i: 'cloud', t: 'Nublado' };
    if (c === 45 || c === 48) return { i: 'fog', t: 'Neblina' };
    if (c >= 51 && c <= 57) return { i: 'rain', t: 'Garoa' };
    if (c >= 61 && c <= 67) return { i: 'rain', t: 'Chuva' };
    if (c >= 71 && c <= 77) return { i: 'snow', t: 'Neve' };
    if (c >= 80 && c <= 82) return { i: 'rain', t: 'Pancadas de chuva' };
    if (c === 85 || c === 86) return { i: 'snow', t: 'Neve' };
    if (c >= 95) return { i: 'storm', t: 'Tempestade' };
    return { i: 'cloud', t: '' };
  }
  ITEMS.weather = {
    name: 'Clima',
    create() { return button('weather', '', (e) => weatherPanel(e.currentTarget), () => (S.weather ? `${S.weather.city}: ${wx(S.weather.code, S.weather.day).t}, ${S.weather.temp}°` : 'Clima: escolha a cidade nas configurações')); },
    update(el) {
      const w = S.weather;
      el.innerHTML = w ? `${I(wx(w.code, w.day).i)}<span class="txt">${w.temp}°</span>` : `${I('cloudSun')}<span class="txt">Clima</span>`;
    }
  };
  function weatherPanel(anchor) {
    openPop(anchor, (body) => {
      const w = S.weather;
      if (!w) {
        body.innerHTML = `<h3>Clima</h3><div class="sub" style="margin-top:4px">Escolha a sua cidade nas configurações da Barra para ver o tempo aqui.</div><div class="btns"><button class="btn primary go">${I('settings')} Escolher cidade</button></div>`;
        body.querySelector('.go').onclick = () => { closePop(); api.settings.open(); };
        return;
      }
      const now = wx(w.code, w.day);
      const days = w.days.map((d, i) => {
        const dt = new Date(d.date + 'T12:00:00');
        const name = i === 0 ? 'Hoje' : dt.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
        return `<div><span>${esc(name)}</span>${I(wx(d.code).i)}<b>${d.max}°</b><span>${d.min}°</span></div>`;
      }).join('');
      body.innerHTML = `<div class="sub">${esc(w.city)}</div>
        <div class="wx-now">${I(now.i)}<div><div class="deg">${w.temp}°</div><div class="sub">${esc(now.t)} · sensação ${w.feels}°</div></div></div>
        <div class="sub" style="margin-top:8px">Umidade ${w.humidity}% · vento ${w.wind} km/h</div>
        <div class="wx-days">${days}</div>`;
    }, { key: 'weather', width: 340 });
  }

  // ---------- Lixeira ----------
  ITEMS.trash = {
    name: 'Lixeira',
    create() { return button('trash', '', (e) => binPanel(e.currentTarget), () => (S.bin.n ? `Lixeira: ${S.bin.n} itens` : 'Lixeira vazia')); },
    update(el) { el.innerHTML = S.bin.n > 0 ? I('trashFull') : I('trash'); }
  };
  function binPanel(anchor) {
    openPop(anchor, (body) => {
      const n = S.bin.n;
      body.innerHTML = `<h3>Lixeira</h3><div class="sub">${n ? `${n} ${n === 1 ? 'item' : 'itens'} · ${fmtBytes(S.bin.size)}` : 'Está vazia.'}</div>
        <div class="btns"><button class="btn open">${I('folder')} Abrir lixeira</button>${n ? `<button class="btn empty">${I('trash')} Esvaziar</button>` : ''}</div>`;
      body.querySelector('.open').onclick = () => { closePop(); api.shell.open('bin'); };
      const e = body.querySelector('.empty');
      if (e) e.onclick = () => { closePop(); api.shell.binEmpty(); }; // o próprio Windows pede confirmação
    }, { key: 'trash', width: 290 });
  }

  // ---------- Dados do app ----------
  api.on('volume', (v) => { if (v) { S.volume = v; update('volume'); if (isOpen('volume')) syncVolPanel(); } });
  api.on('mixer', (m) => { S.mixer = Array.isArray(m) ? m : []; if (isOpen('volume')) paintMixer(); });
  api.on('power', (p) => { if (p) { S.power = p; update('battery'); afterLayout(); } });
  api.on('net', (n) => { if (n) { S.net = n; update('network'); } });
  api.on('bin', (b) => { if (b) { S.bin = b; update('trash'); } });
  api.on('media:state', (m) => { S.media = m || { sessions: [] }; update('media'); if (isOpen('media')) paintMediaPanel(); });
  api.on('media:art', (a) => { if (a && a.id) { S.arts.set(a.id, a); update('media'); if (isOpen('media')) paintMediaPanel(); } });
  api.on('weather', (w) => { S.weather = w; update('weather'); });
  void placePop; void tipFor;
  window.Bar.rerender();
})();
