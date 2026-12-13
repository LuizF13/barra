// Vidro líquido da Barra.
// Cada pedaço de vidro desenha, por trás do conteúdo, o trecho do papel de parede que fica atrás
// dele na tela, e passa esse trecho por um filtro SVG: refração nas bordas (como uma lente),
// leve separação de cores na beirada, desfoque e saturação. Por cima vão a cor (tinta) e o brilho.
(() => {
  const SVGNS = 'http://www.w3.org/2000/svg';
  const defs = document.querySelector('#filters defs');
  const items = new Map(); // el -> { id, bg, filter, img, maps, w, h, pad, radius, kind }
  let seq = 0;
  let wall = { url: '', rect: { x: 0, y: 0, w: 0, h: 0 }, color: '#202020' };
  let params = { refraction: 60, blur: 6, saturate: 1.6, style: 'liquid' };

  // Posição na página sem contar animações (transform), para o papel de parede não "andar".
  function layoutPos(el) {
    let x = 0, y = 0, n = el;
    while (n) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
    return { x, y };
  }

  function radiusOf(el, w, h) {
    const r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    return Math.max(0, Math.min(r, w / 2, h / 2));
  }

  // Mapa de deslocamento: neutro (cinza 128) no meio; perto da borda empurra a imagem para dentro,
  // mais forte quanto mais perto da beirada. R = deslocamento em x, G = em y.
  function makeMap(w, h, pad, r, bezel) {
    const W = Math.max(1, Math.round(w + pad * 2)), H = Math.max(1, Math.round(h + pad * 2));
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(W, H);
    const d = img.data;
    const x0 = pad, y0 = pad, x1 = pad + w, y1 = pad + h;
    const ix0 = x0 + r, iy0 = y0 + r, ix1 = x1 - r, iy1 = y1 - r;
    for (let py = 0; py < H; py++) {
      for (let px = 0; px < W; px++) {
        const o = (py * W + px) * 4;
        let vx = 0, vy = 0;
        const cx = px + 0.5, cy = py + 0.5;
        if (cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1) {
          const qx = Math.min(Math.max(cx, ix0), ix1), qy = Math.min(Math.max(cy, iy0), iy1);
          const dx = cx - qx, dy = cy - qy;
          const len = Math.hypot(dx, dy);
          let dist, nx, ny;
          if (len > 0) { dist = r - len; nx = -dx / len; ny = -dy / len; }
          else {
            const dl = cx - x0, dr = x1 - cx, dt = cy - y0, db = y1 - cy;
            const m = Math.min(dl, dr, dt, db);
            dist = m;
            if (m === dl) { nx = 1; ny = 0; } else if (m === dr) { nx = -1; ny = 0; } else if (m === dt) { nx = 0; ny = 1; } else { nx = 0; ny = -1; }
          }
          if (dist >= 0 && dist < bezel) {
            const t = dist / bezel;
            const mag = Math.pow(1 - t, 2.4);
            vx = nx * mag; vy = ny * mag;
          }
        }
        d[o] = 128 + Math.round(vx * 127);
        d[o + 1] = 128 + Math.round(vy * 127);
        d[o + 2] = 128;
        d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  }

  function buildFilter(id) {
    const f = document.createElementNS(SVGNS, 'filter');
    f.setAttribute('id', id);
    f.setAttribute('filterUnits', 'userSpaceOnUse');
    f.setAttribute('primitiveUnits', 'userSpaceOnUse');
    f.setAttribute('color-interpolation-filters', 'sRGB');
    f.innerHTML = `
      <feImage result="map" preserveAspectRatio="none" x="0" y="0"/>
      <feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G" result="dr"/>
      <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
      <feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G" result="dg"/>
      <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>
      <feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G" result="db"/>
      <feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
      <feBlend in="r" in2="g" mode="screen" result="rg"/>
      <feBlend in="rg" in2="b" mode="screen"/>`;
    defs.appendChild(f);
    return f;
  }

  function register(el, kind = 'bar') {
    if (items.has(el)) return;
    const id = 'lg' + (++seq);
    el.classList.add('glass');
    // As camadas do vidro ficam num invólucro recortado; o conteúdo pode sair para fora (ícones da doca crescendo).
    const wrap = document.createElement('div'); wrap.className = 'g-wrap';
    const bg = document.createElement('div'); bg.className = 'g-bg';
    const tint = document.createElement('div'); tint.className = 'g-tint';
    const rim = document.createElement('div'); rim.className = 'g-rim';
    wrap.append(bg, tint, rim);
    el.prepend(wrap);
    const filter = buildFilter(id);
    const it = { id, el, wrap, bg, tint, rim, filter, w: 0, h: 0, pad: 0, radius: -1, kind, key: '' };
    items.set(el, it);
    ro.observe(el);
    update(it, true);
  }

  function unregister(el) {
    const it = items.get(el);
    if (!it) return;
    ro.unobserve(el);
    it.filter.remove();
    it.wrap.remove();
    el.classList.remove('glass');
    items.delete(el);
  }

  function blurFor(it) { return it.kind === 'pop' ? Math.max(params.blur, 22) : params.blur; }

  function update(it, force) {
    const el = it.el;
    if (!el.isConnected) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) return;
    const blur = blurFor(it);
    const pad = Math.ceil(blur * 2 + 4);
    const r = radiusOf(el, w, h);
    // Papel de parede no lugar certo, atrás deste pedaço de vidro.
    const p = layoutPos(el);
    const bg = it.bg;
    bg.style.inset = `-${pad}px`;
    bg.style.backgroundColor = wall.color;
    bg.style.backgroundImage = wall.url ? `url("${wall.url}")` : 'none';
    bg.style.backgroundSize = `${wall.rect.w}px ${wall.rect.h}px`;
    bg.style.backgroundPosition = `${wall.rect.x - (p.x - pad)}px ${wall.rect.y - (p.y - pad)}px`;
    const refr = params.style === 'solid' ? 0 : params.refraction;
    const sat = params.style === 'solid' ? 1 : params.saturate;
    const key = `${w}x${h}|${pad}|${r}|${refr}`;
    if (refr > 0 && (force || key !== it.key)) {
      it.key = key;
      const bezel = Math.max(6, Math.min(r > 0 ? r * 0.9 : 18, h * 0.42, 26));
      const url = makeMap(w, h, pad, r, bezel);
      const W = Math.round(w + pad * 2), H = Math.round(h + pad * 2);
      it.filter.setAttribute('x', 0); it.filter.setAttribute('y', 0);
      it.filter.setAttribute('width', W); it.filter.setAttribute('height', H);
      const fe = it.filter.querySelector('feImage');
      fe.setAttribute('href', url);
      fe.setAttribute('width', W); fe.setAttribute('height', H);
      const s = refr * 0.62 * (it.kind === 'pop' ? 1.15 : 1);
      const maps = it.filter.querySelectorAll('feDisplacementMap');
      maps[0].setAttribute('scale', s);
      maps[1].setAttribute('scale', s * 0.93);
      maps[2].setAttribute('scale', s * 0.86);
    }
    const f = [];
    if (refr > 0) f.push(`url(#${it.id})`);
    if (blur > 0) f.push(`blur(${blur}px)`);
    f.push(`saturate(${sat})`);
    bg.style.filter = f.join(' ');
    bg.style.display = params.style === 'solid' ? 'none' : '';
  }

  let pending = new Set();
  let raf = 0;
  function schedule(it) {
    if (it) pending.add(it); else items.forEach((x) => pending.add(x));
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const list = [...pending];
      pending = new Set();
      list.forEach((x) => update(x));
    });
  }
  const ro = new ResizeObserver((entries) => { for (const e of entries) { const it = items.get(e.target); if (it) schedule(it); } });

  window.Glass = {
    register,
    unregister,
    setWall(w) { if (w) { wall = w; schedule(); } },
    setParams(p) { params = { ...params, ...p }; items.forEach((it) => { it.key = ''; }); schedule(); },
    refresh(el) { if (el) { const it = items.get(el); if (it) update(it); } else items.forEach((it) => update(it)); },
    schedule: (el) => schedule(el ? items.get(el) : null)
  };
})();
