import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('pulseopsWidget', {
  onTick: (cb: (tick: any) => void) => {
    const handler = (_: unknown, tick: any) => cb(tick)
    ipcRenderer.on('monitor:tick', handler)
    return () => ipcRenderer.removeListener('monitor:tick', handler)
  },
  start: () => ipcRenderer.invoke('monitor:start', ['fast']),
  stop: () => ipcRenderer.invoke('monitor:stop', ['fast']),
  hide: () => ipcRenderer.invoke('widget:hide')
})
