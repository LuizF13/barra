// Um PowerShell escondido que fica aberto conversando com o app: recebe comandos (uma linha
// cada) e responde com uma linha JSON por novidade: {"type": "...", "data": ...}.
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const path = require('path');

// Dentro do instalador os scripts ficam fora do pacote .asar para o PowerShell conseguir ler.
function unpacked(file) {
  return path.join(__dirname, file).replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
}

class Bridge extends EventEmitter {
  constructor(file) {
    super();
    this.file = file;
    this.proc = null;
    this.stopped = true;
    this.delay = 1000;
  }

  start() {
    if (this.proc) return;
    this.stopped = false;
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', unpacked(this.file)], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe']
    });
    this.proc = p;
    let buf = '';
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }
        if (msg && msg.type) {
          if (msg.type === 'ready') this.delay = 1000;
          this.emit('raw', msg);
          this.emit('msg', msg.type, msg.data);
          this.emit(msg.type, msg.data);
        }
      }
    });
    let err = '';
    p.stderr.on('data', (d) => { if (err.length < 4000) err += d; });
    p.stdin.on('error', () => {});
    p.on('error', () => {});
    p.on('exit', (code) => {
      if (this.proc === p) this.proc = null;
      if (process.env.BARRA_DEBUG && err) require('fs').appendFileSync(process.env.BARRA_DEBUG, `[${this.file}] ${err}\n`);
      this.emit('exit', code);
      if (this.stopped) return;
      // Caiu? Volta sozinha, esperando um pouco mais a cada tentativa.
      setTimeout(() => { if (!this.stopped) this.start(); }, this.delay);
      this.delay = Math.min(this.delay * 2, 30000);
    });
  }

  send(line) {
    if (!this.proc || typeof line !== 'string' || /[\r\n]/.test(line)) return false;
    try { this.proc.stdin.write(line + '\n'); return true; } catch { return false; }
  }

  // Fecha a entrada: a ponte termina o que precisa (devolver a barra do Windows) e sai sozinha.
  stop() {
    this.stopped = true;
    const p = this.proc;
    if (!p) return;
    try { p.stdin.end(); } catch { /* já fechou */ }
    setTimeout(() => { try { p.kill(); } catch { /* já saiu */ } }, 2500);
  }

  get running() { return !!this.proc; }
}

module.exports = { Bridge, unpacked };
