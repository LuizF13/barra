// Música tocando (o mesmo controle de mídia do Windows que a Ilha usa).
// A ponte de mídia só fica aberta quando o widget de mídia está na barra.
const { EventEmitter } = require('events');
const { nativeImage, shell } = require('electron');
const { spawn } = require('child_process');
const { Bridge } = require('./bridge');

const bus = new EventEmitter();
const bridge = new Bridge('media.ps1');
let lastState = null;
const arts = new Map();

bridge.on('raw', (msg) => {
  if (msg.type === 'state') {
    lastState = { ...msg.data, at: Date.now() };
    if (!Array.isArray(lastState.sessions)) lastState.sessions = lastState.sessions ? [lastState.sessions] : [];
    bus.emit('state', lastState);
  } else if (msg.type === 'art') {
    // A capa chega grande; reduz para 160 px.
    let url = null;
    if (msg.data) {
      try {
        const img = nativeImage.createFromBuffer(Buffer.from(msg.data, 'base64'));
        if (!img.isEmpty()) url = 'data:image/jpeg;base64,' + img.resize({ width: 160, height: 160, quality: 'best' }).toJPEG(88).toString('base64');
      } catch { url = null; }
    }
    const a = { id: msg.id, rev: msg.rev, url };
    arts.set(msg.id, a);
    bus.emit('art', a);
  }
});

const ALLOWED = new Set(['play', 'pause', 'toggle', 'next', 'prev', 'seek']);
function command(cmd, id, arg) {
  if (!ALLOWED.has(cmd) || typeof id !== 'string') return;
  let line = `${cmd} ${encodeURIComponent(id)}`;
  if (cmd === 'seek') line += ' ' + Math.max(0, Number(arg) || 0).toFixed(2);
  bridge.send(line);
}

// Traz o player para a frente.
function focusPlayer(id) {
  if (typeof id !== 'string') return false;
  if (/spotify/i.test(id)) { shell.openExternal('spotify:'); return true; }
  if (id.includes('!')) { spawn('explorer.exe', ['shell:AppsFolder\\' + id], { windowsHide: true, detached: true }).unref(); return true; }
  return false;
}

function setActive(on) {
  if (on && bridge.stopped) bridge.start();
  else if (!on && !bridge.stopped) { bridge.stop(); lastState = null; bus.emit('state', { sessions: [] }); }
}

module.exports = {
  setActive, command, focusPlayer,
  stop: () => bridge.stop(),
  on: (ev, fn) => bus.on(ev, fn),
  last: () => lastState,
  arts: () => [...arts.values()]
};
