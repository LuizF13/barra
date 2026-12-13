const { contextBridge, ipcRenderer } = require('electron');

const invoke = (ch, ...a) => ipcRenderer.invoke(ch, ...a);
const send = (ch, ...a) => ipcRenderer.send(ch, ...a);
const on = (ch, fn) => ipcRenderer.on(ch, (_e, data) => fn(data));

contextBridge.exposeInMainWorld('barra', {
  on,
  hit: (rects) => send('bar:hit', rects),
  focus: (v) => send('bar:focus', !!v),
  alive: (painted) => send('bar:alive', !!painted),
  icon: (target) => invoke('icon:get', target),
  config: {
    get: () => invoke('config:get'),
    set: (patch) => invoke('config:set', patch),
    reset: () => invoke('config:reset'),
    presets: () => invoke('config:presets')
  },
  apps: {
    launch: (key) => invoke('apps:launch', key),
    pin: (key) => invoke('apps:pin', key),
    unpin: (key) => invoke('apps:unpin', key),
    reorder: (ids) => invoke('apps:reorder', ids),
    installed: () => invoke('apps:installed'),
    addPin: (pin) => invoke('apps:addPin', pin),
    pickFile: () => invoke('apps:pickFile'),
    reimport: () => invoke('apps:reimport')
  },
  win: {
    activate: (h) => send('win:activate', h),
    minimize: (h) => send('win:minimize', h),
    close: (h) => send('win:close', h)
  },
  shell: {
    keys: (name) => send('shell:keys', name),
    tray: () => send('shell:tray'),
    open: (name) => send('shell:open', name),
    binEmpty: () => send('shell:binEmpty')
  },
  vol: {
    set: (v) => send('vol:set', v),
    mute: (on) => send('vol:mute', on),
    mixer: (on) => send('vol:mixer', on),
    app: (pid, v) => send('vol:app', pid, v),
    appMute: (pid, on) => send('vol:appMute', pid, on),
    appIcon: (exe) => invoke('vol:appIcon', exe)
  },
  media: {
    cmd: (cmd, id, arg) => send('media:cmd', cmd, id, arg),
    focus: (id) => invoke('media:focus', id)
  },
  weather: { search: (q) => invoke('weather:search', q), refresh: () => invoke('weather:refresh') },
  sysStats: () => invoke('sys:stats'),
  settings: {
    open: () => send('settings:open'),
    close: () => send('settings:close'),
    minimize: () => send('settings:minimize')
  },
  quit: () => send('barra:quit'),
  update: { get: () => invoke('update:get'), check: () => invoke('update:check'), install: () => send('update:install') }
});
