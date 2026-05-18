/// <reference types="vite/client" />
import type { IpcApi } from '../electron/types'

declare global {
  interface Window {
    pulseops: IpcApi
    pulseopsWidget: {
      onTick: (cb: (tick: any) => void) => () => void
      start: () => Promise<void>
      stop: () => Promise<void>
      hide: () => void
    }
  }
}

export {}
