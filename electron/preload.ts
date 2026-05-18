import { contextBridge, ipcRenderer } from 'electron'
import type { IpcApi } from './types'

const api: IpcApi = {
  system: {
    info: () => ipcRenderer.invoke('system:info'),
    quit: () => ipcRenderer.invoke('app:quit'),
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    closeToTray: () => ipcRenderer.invoke('window:close'),
    elevate: (action) => ipcRenderer.invoke('system:elevate', action),
    appVersion: () => ipcRenderer.invoke('system:appVersion'),
    portableFallback: () => ipcRenderer.invoke('system:portableFallback')
  },
  monitor: {
    start: (categories) => ipcRenderer.invoke('monitor:start', categories),
    stop: (categories) => ipcRenderer.invoke('monitor:stop', categories),
    onTick: (cb) => {
      const handler = (_: unknown, tick: any) => cb(tick)
      ipcRenderer.on('monitor:tick', handler)
      return () => ipcRenderer.removeListener('monitor:tick', handler)
    },
    onError: (cb) => {
      const handler = (_: unknown, err: any) => cb(err)
      ipcRenderer.on('monitor:error', handler)
      return () => ipcRenderer.removeListener('monitor:error', handler)
    }
  },
  process: {
    kill: (pid) => ipcRenderer.invoke('process:kill', pid)
  },
  cleaner: {
    listCategories: () => ipcRenderer.invoke('cleaner:list'),
    scan: (categories) => ipcRenderer.invoke('cleaner:scan', categories),
    execute: (itemIds, mode) => ipcRenderer.invoke('cleaner:execute', { itemIds, mode }),
    onProgress: (cb) => {
      const handler = (_: unknown, p: any) => cb(p)
      ipcRenderer.on('cleaner:progress', handler)
      return () => ipcRenderer.removeListener('cleaner:progress', handler)
    },
    history: () => ipcRenderer.invoke('cleaner:history')
  },
  startup: {
    list: () => ipcRenderer.invoke('startup:list'),
    toggle: (id, disabled) => ipcRenderer.invoke('startup:toggle', { id, disabled })
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (patch) => ipcRenderer.invoke('settings:set', patch)
  },
  widget: {
    show: () => ipcRenderer.invoke('widget:show'),
    hide: () => ipcRenderer.invoke('widget:hide'),
    toggle: () => ipcRenderer.invoke('widget:toggle')
  },
  gaming: {
    enable: () => ipcRenderer.invoke('gaming:enable'),
    disable: () => ipcRenderer.invoke('gaming:disable'),
    status: () => ipcRenderer.invoke('gaming:status')
  },
  ram: {
    trim: () => ipcRenderer.invoke('ram:trim')
  },
  disk: {
    health: () => ipcRenderer.invoke('disk:health'),
    smartctlAvailable: () => ipcRenderer.invoke('disk:smartctlAvailable')
  },
  notifications: {
    setEnabled: (b) => ipcRenderer.invoke('notifications:setEnabled', b),
    isEnabled: () => ipcRenderer.invoke('notifications:isEnabled')
  },
  scheduler: {
    get: () => ipcRenderer.invoke('scheduler:get'),
    set: (patch) => ipcRenderer.invoke('scheduler:set', patch),
    runNow: () => ipcRenderer.invoke('scheduler:runNow')
  },
  ai: {
    analyze: () => ipcRenderer.invoke('ai:analyze'),
    explain: (ruleId) => ipcRenderer.invoke('ai:explain', ruleId),
    status: () => ipcRenderer.invoke('ai:status'),
    setConfig: (cfg) => ipcRenderer.invoke('ai:setConfig', cfg),
    clearConfig: () => ipcRenderer.invoke('ai:clearConfig'),
    test: () => ipcRenderer.invoke('ai:test'),
    ask: (query, includeSnapshot) =>
      ipcRenderer.invoke('ai:ask', { query, includeSnapshot }),
    intent: (intent, payload) =>
      ipcRenderer.invoke('ai:intent', { intent, payload })
  }
}

contextBridge.exposeInMainWorld('pulseops', api)

// Navigate event from tray
ipcRenderer.on('app:navigate', (_, route: string) => {
  window.dispatchEvent(new CustomEvent('app:navigate', { detail: route }))
})

ipcRenderer.on('cleaner:action', (_, payload) => {
  window.dispatchEvent(new CustomEvent('cleaner:action', { detail: payload }))
})
