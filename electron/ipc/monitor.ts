import { ipcMain, BrowserWindow, utilityProcess, UtilityProcess, app } from 'electron'
import path from 'path'
import { logger } from '../services/logger'
import { updateTrayStatus } from '../services/tray'
import { processFastTick, processSlowTick } from '../services/notifications'

let worker: UtilityProcess | null = null
let workerReady = false
let restartCount = 0
let restartWindowStart = 0

function workerPath(): string {
  // Built into out/main/monitor.worker.js by electron-vite (defined in config inputs)
  return path.join(__dirname, 'monitor.worker.js')
}

interface SubscriberMap {
  fast: Set<number> // webContents id
  slow: Set<number>
}

const subscribers: SubscriberMap = { fast: new Set(), slow: new Set() }

function broadcast(channel: string, payload: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed()) continue
    win.webContents.send(channel, payload)
  }
}

function spawnWorker(): void {
  const file = workerPath()
  worker = utilityProcess.fork(file, [], {
    serviceName: 'pulseops-monitor',
    stdio: 'pipe'
  })
  workerReady = false

  worker.on('message', (msg: any) => {
    if (!msg || typeof msg !== 'object') return
    switch (msg.type) {
      case 'worker:ready':
        worker?.postMessage({
          type: 'init',
          resourcesPath: app.isPackaged ? process.resourcesPath : null
        })
        break
      case 'init:done':
        workerReady = true
        broadcast('monitor:ready', msg.data)
        // Re-subscribe whatever the renderer asked for previously
        const cats: ('fast' | 'slow')[] = []
        if (subscribers.fast.size > 0) cats.push('fast')
        if (subscribers.slow.size > 0) cats.push('slow')
        if (cats.length > 0) worker?.postMessage({ type: 'subscribe', categories: cats })
        break
      case 'tick:fast':
        broadcast('monitor:tick', { kind: 'fast', payload: msg.data })
        // Update tray with latest CPU/RAM
        try {
          updateTrayStatus(msg.data?.cpu?.usage ?? 0, msg.data?.memory?.percent ?? 0)
        } catch {
          // ignore tray errors
        }
        try {
          processFastTick(msg.data)
        } catch {
          // ignore notification errors
        }
        break
      case 'tick:slow':
        broadcast('monitor:tick', { kind: 'slow', payload: msg.data })
        try {
          processSlowTick(msg.data)
        } catch {
          // ignore notification errors
        }
        break
      case 'error':
        broadcast('monitor:error', msg.data)
        break
    }
  })

  worker.stdout?.on('data', (d) => logger().debug({ src: 'worker' }, d.toString()))
  worker.stderr?.on('data', (d) => logger().warn({ src: 'worker' }, d.toString()))

  worker.on('exit', (code) => {
    logger().warn({ code }, 'monitor worker exited')
    workerReady = false
    worker = null
    // Restart with backoff -- max 3 times in 60 seconds
    const now = Date.now()
    if (now - restartWindowStart > 60_000) {
      restartWindowStart = now
      restartCount = 0
    }
    if (restartCount < 3) {
      restartCount++
      setTimeout(spawnWorker, 500)
    } else {
      broadcast('monitor:fatal', {
        message: 'Monitoring engine offline. Restart aplikasi diperlukan.'
      })
    }
  })
}

export function startMonitor(): void {
  if (!worker) spawnWorker()
}

export function stopMonitor(): void {
  if (!worker) return
  worker.postMessage({ type: 'shutdown' })
  // give it time to exit gracefully
  setTimeout(() => {
    if (worker) {
      try {
        worker.kill()
      } catch {
        // ignore
      }
      worker = null
    }
  }, 500)
}

export function registerMonitorIpc(): void {
  ipcMain.handle('monitor:start', (e, categories: ('fast' | 'slow')[]) => {
    const id = e.sender.id
    for (const c of categories) subscribers[c].add(id)
    startMonitor()
    if (workerReady) worker?.postMessage({ type: 'subscribe', categories })
  })

  ipcMain.handle('monitor:stop', (e, categories: ('fast' | 'slow')[]) => {
    const id = e.sender.id
    for (const c of categories) subscribers[c].delete(id)
    if (workerReady) worker?.postMessage({ type: 'unsubscribe', categories })
  })

  // Cleanup when a renderer goes away
  app.on('browser-window-created', (_, win) => {
    win.webContents.on('destroyed', () => {
      const id = win.webContents.id
      const cats: ('fast' | 'slow')[] = []
      if (subscribers.fast.delete(id)) cats.push('fast')
      if (subscribers.slow.delete(id)) cats.push('slow')
      if (cats.length > 0 && workerReady) {
        worker?.postMessage({ type: 'unsubscribe', categories: cats })
      }
    })
  })
}
