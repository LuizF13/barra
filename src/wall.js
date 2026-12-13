// Papel de parede atrás da barra: o vidro da Barra desenha o pedaço do papel de parede que fica
// atrás dela (com desfoque e refração), já que a área da barra é reservada e as janelas não passam por baixo.
const { nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

const TRANSCODED = () => path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Themes', 'TranscodedWallpaper');

let info = { path: '', pos: 4, color: 0 };
let lastKey = '';

function setInfo(i) { if (i && typeof i === 'object') info = { ...info, ...i }; }

function hex(colorref) {
  const c = Number(colorref) >>> 0;
  const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

function sourceFile() {
  // O Windows guarda uma cópia do papel de parede que está na tela; é a fonte mais confiável.
  try { if (fs.statSync(TRANSCODED()).size > 0) return TRANSCODED(); } catch { /* sem cópia */ }
  if (info.path && fs.existsSync(info.path)) return info.path;
  return '';
}

function stamp() {
  const f = sourceFile();
  let m = 0;
  try { m = f ? fs.statSync(f).mtimeMs : 0; } catch { m = 0; }
  return `${f}|${m}|${info.pos}|${info.color}`;
}

// display: tela principal; stripH: altura (em pontos) da janela da barra, colada embaixo.
// Devolve o que a página precisa: imagem, onde ela fica dentro da janela, cor de fundo e brilho médio.
function build(display, stripH, force) {
  const key = stamp() + `|${display.bounds.width}x${display.bounds.height}@${display.scaleFactor}|${stripH}`;
  if (!force && key === lastKey) return null;
  lastKey = key;
  const W = display.bounds.width, H = display.bounds.height, sf = display.scaleFactor || 1;
  const color = hex(info.color);
  const y0 = H - stripH;
  const out = { url: '', rect: { x: 0, y: 0, w: W, h: stripH }, color, lum: lumOfHex(color) };
  const f = sourceFile();
  if (!f) return out;
  let img;
  try { img = nativeImage.createFromBuffer(fs.readFileSync(f)); } catch { img = null; }
  if (!img || img.isEmpty()) return out;
  const { width: iw, height: ih } = img.getSize();
  let w, h;
  const pos = Number(info.pos);
  if (pos === 2) { w = W; h = H; }                                     // esticar
  else if (pos === 3) { const s = Math.min(W / iw, H / ih); w = iw * s; h = ih * s; } // ajustar
  else if (pos === 0) { w = iw / sf; h = ih / sf; }                     // centralizar
  else { const s = Math.max(W / iw, H / ih); w = iw * s; h = ih * s; } // preencher (padrão), lado a lado, estender
  const x = (W - w) / 2, y = (H - h) / 2;
  // Só o pedaço que fica atrás da janela da barra.
  const top = Math.max(y0, y), bottom = Math.min(H, y + h);
  if (bottom <= top) return out;
  const scale = Math.min(sf, 2560 / w);
  const scaled = img.resize({ width: Math.round(w * scale), height: Math.round(h * scale), quality: 'good' });
  const crop = scaled.crop({ x: 0, y: Math.round((top - y) * scale), width: Math.round(w * scale), height: Math.max(1, Math.round((bottom - top) * scale)) });
  out.url = 'data:image/jpeg;base64,' + crop.toJPEG(88).toString('base64');
  out.rect = { x, y: top - y0, w, h: bottom - top };
  out.lum = lumBottom(crop, Math.round(Math.min(90, bottom - top) * scale));
  return out;
}

function lumOfHex(h) {
  const n = parseInt(h.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}
// Brilho médio da faixa de baixo (onde fica a barra): decide se o texto fica claro ou escuro.
function lumBottom(img, rows) {
  try {
    const { width, height } = img.getSize();
    const bmp = img.toBitmap(); // BGRA
    let sum = 0, n = 0;
    for (let y = Math.max(0, height - rows); y < height; y += 3) {
      for (let x = 0; x < width; x += 6) {
        const o = (y * width + x) * 4;
        sum += (0.0722 * bmp[o] + 0.7152 * bmp[o + 1] + 0.2126 * bmp[o + 2]) / 255;
        n++;
      }
    }
    return n ? sum / n : 0.5;
  } catch { return 0.5; }
}

module.exports = { setInfo, build, stamp };
