import { ipcMain } from 'electron'
import si from 'systeminformation'
import os from 'os'
import { app } from 'electron'
import type { SystemInfo } from '../types'
import { isPortableFallback } from '../services/paths'

export function registerSystemIpc(): void {
  ipcMain.handle('system:info', async (): Promise<SystemInfo> => {
    const [cpu, mem, gpus, fs] = await Promise.all([
      si.cpu().catch(() => null),
      si.mem().catch(() => null),
      si.graphics().catch(() => ({ controllers: [] as any })),
      si.fsSize().catch(() => [] as any[])
    ])

    return {
      os: {
        platform: os.platform(),
        release: os.release(),
        distro: 'Windows',
        arch: os.arch(),
        hostname: os.hostname()
      },
      cpu: {
        manufacturer: cpu?.manufacturer ?? 'Unknown',
        brand: cpu?.brand ?? 'Unknown CPU',
        cores: cpu?.cores ?? os.cpus().length,
        physicalCores: cpu?.physicalCores ?? os.cpus().length,
        speedGhz: cpu?.speed ?? 0
      },
      gpus: (gpus as any).controllers.map((c: any) => ({
        vendor: c.vendor ?? 'Unknown',
        name: c.model ?? c.name ?? 'GPU',
        vramTotal: typeof c.memoryTotal === 'number' ? c.memoryTotal * 1024 * 1024 : null
      })),
      totalMemory: mem?.total ?? os.totalmem(),
      disks: (fs as any[]).map((d) => ({
        device: d.fs,
        type: d.type,
        name: d.mount,
        size: d.size
      }))
    }
  })

  ipcMain.handle('system:portableFallback', async () => {
    return { fallback: isPortableFallback() }
  })

  ipcMain.handle('system:appVersion', () => app.getVersion())
}
