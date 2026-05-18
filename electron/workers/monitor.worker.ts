/**
 * Monitor Worker (Electron utilityProcess).
 *
 * Owns:
 *  - Two tickers: fast (1s) and slow (2s)
 *  - Pubsub: only one ticker per category regardless of subscriber count
 *  - GPU vendor detection at boot, NVIDIA stream when available
 *
 * Communicates with main via parentPort messages.
 */

import path from 'path'
import { collectCpu } from './collectors/cpu'
import { collectMemory } from './collectors/memory'
import { collectGpuFallback } from './collectors/gpu-fallback'
import {
  probeNvidia,
  startNvidiaStream,
  readNvidiaLatest,
  stopNvidiaStream
} from './collectors/gpu-nvidia'
import { collectNetwork } from './collectors/network'
import { collectDiskUsage, collectDiskIO } from './collectors/disk'
import { collectTopProcesses } from './collectors/processes'
import { RingBuffer } from './ring-buffer'
import type { FastTickPayload, SlowTickPayload } from '../types'

// utilityProcess exposes parentPort on `process` (NOT on the 'electron' module).
// See: https://www.electronjs.org/docs/latest/api/utility-process
// We type it loosely to keep this file decoupled from Electron internals.
interface UtilityParentPort {
  postMessage: (msg: unknown) => void
  on: (event: 'message', cb: (msg: any) => void) => void
}
const port = (process as unknown as { parentPort: UtilityParentPort }).parentPort

interface State {
  fastTimer: NodeJS.Timeout | null
  slowTimer: NodeJS.Timeout | null
  fastSubs: number
  slowSubs: number
  nvidiaAvailable: boolean
  fastBuffer: RingBuffer<FastTickPayload>
  slowBuffer: RingBuffer<SlowTickPayload>
  resourcesPath: string | null
}

const state: State = {
  fastTimer: null,
  slowTimer: null,
  fastSubs: 0,
  slowSubs: 0,
  nvidiaAvailable: false,
  fastBuffer: new RingBuffer<FastTickPayload>(900), // 15 minutes @ 1s
  slowBuffer: new RingBuffer<SlowTickPayload>(450),
  resourcesPath: null
}

function getResourcesBin(name: string): string {
  // Worker runs in Node context; we receive resourcesPath from main at init.
  if (state.resourcesPath) {
    return path.join(state.resourcesPath, 'bin', name)
  }
  // dev fallback
  return path.join(process.cwd(), 'resources', 'bin', name)
}

function send(type: string, data: unknown): void {
  port?.postMessage({ type, data })
}

async function fastTick(): Promise<void> {
  try {
    const t = Date.now()
    const [cpu, memory, network] = await Promise.all([
      collectCpu(),
      collectMemory(),
      collectNetwork()
    ])

    let gpus
    if (state.nvidiaAvailable) {
      gpus = readNvidiaLatest()
      if (gpus.length === 0) gpus = await collectGpuFallback()
    } else {
      gpus = await collectGpuFallback()
    }

    const payload: FastTickPayload = { t, cpu, memory, gpus, network }
    state.fastBuffer.push(payload)
    send('tick:fast', payload)
  } catch (err) {
    send('error', { source: 'fast', message: (err as Error).message })
  }
}

async function slowTick(): Promise<void> {
  try {
    const t = Date.now()
    const [diskUsage, diskIO, processes] = await Promise.all([
      collectDiskUsage(),
      collectDiskIO(),
      collectTopProcesses(15)
    ])
    const payload: SlowTickPayload = { t, diskUsage, diskIO, processes }
    state.slowBuffer.push(payload)
    send('tick:slow', payload)
  } catch (err) {
    send('error', { source: 'slow', message: (err as Error).message })
  }
}

function startFast(): void {
  if (state.fastTimer) return
  fastTick()
  state.fastTimer = setInterval(fastTick, 1000)
}

function stopFast(): void {
  if (state.fastTimer) {
    clearInterval(state.fastTimer)
    state.fastTimer = null
  }
}

function startSlow(): void {
  if (state.slowTimer) return
  slowTick()
  state.slowTimer = setInterval(slowTick, 2000)
}

function stopSlow(): void {
  if (state.slowTimer) {
    clearInterval(state.slowTimer)
    state.slowTimer = null
  }
}

async function init(resourcesPath: string | null): Promise<void> {
  state.resourcesPath = resourcesPath
  // Detect NVIDIA once
  state.nvidiaAvailable = await probeNvidia(getResourcesBin)
  if (state.nvidiaAvailable) {
    startNvidiaStream(getResourcesBin)
  }
  send('init:done', { nvidiaAvailable: state.nvidiaAvailable })
}

port?.on('message', async (msg: any) => {
  if (!msg || typeof msg !== 'object') return
  switch (msg.type) {
    case 'init':
      await init(msg.resourcesPath ?? null)
      break
    case 'subscribe': {
      const cats: ('fast' | 'slow')[] = msg.categories ?? []
      for (const c of cats) {
        if (c === 'fast') {
          state.fastSubs++
          startFast()
        } else if (c === 'slow') {
          state.slowSubs++
          startSlow()
        }
      }
      break
    }
    case 'unsubscribe': {
      const cats: ('fast' | 'slow')[] = msg.categories ?? []
      for (const c of cats) {
        if (c === 'fast') {
          state.fastSubs = Math.max(0, state.fastSubs - 1)
          if (state.fastSubs === 0) stopFast()
        } else if (c === 'slow') {
          state.slowSubs = Math.max(0, state.slowSubs - 1)
          if (state.slowSubs === 0) stopSlow()
        }
      }
      break
    }
    case 'history': {
      const cat = msg.category as 'fast' | 'slow'
      const n = msg.n ?? 300
      const items =
        cat === 'fast' ? state.fastBuffer.last(n) : state.slowBuffer.last(n)
      send('history:reply', { id: msg.id, items, category: cat })
      break
    }
    case 'shutdown': {
      stopFast()
      stopSlow()
      stopNvidiaStream()
      port?.postMessage({ type: 'shutdown:ack' })
      setTimeout(() => process.exit(0), 50)
      break
    }
  }
})

// Handshake
send('worker:ready', null)
