import { create } from 'zustand'
import { subscribeWithSelector } from 'zustand/middleware'
import type { FastTickPayload, SlowTickPayload } from '../../electron/types'

const FAST_BUFFER = 300 // 5 minutes @ 1s
const SLOW_BUFFER = 150 // 5 minutes @ 2s

interface MonitorState {
  fast: FastTickPayload[]
  slow: SlowTickPayload[]
  latestFast: FastTickPayload | null
  latestSlow: SlowTickPayload | null
  ready: boolean
  fatalError: string | null
  pushFast: (s: FastTickPayload) => void
  pushSlow: (s: SlowTickPayload) => void
  setReady: (b: boolean) => void
  setFatal: (m: string | null) => void
}

export const useMonitorStore = create<MonitorState>()(
  subscribeWithSelector((set) => ({
    fast: [],
    slow: [],
    latestFast: null,
    latestSlow: null,
    ready: false,
    fatalError: null,
    pushFast: (s) =>
      set((state) => {
        const next = state.fast.length >= FAST_BUFFER ? state.fast.slice(1) : state.fast
        return { fast: [...next, s], latestFast: s }
      }),
    pushSlow: (s) =>
      set((state) => {
        const next = state.slow.length >= SLOW_BUFFER ? state.slow.slice(1) : state.slow
        return { slow: [...next, s], latestSlow: s }
      }),
    setReady: (b) => set({ ready: b }),
    setFatal: (m) => set({ fatalError: m })
  }))
)
