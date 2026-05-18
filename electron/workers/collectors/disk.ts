import si from 'systeminformation'
import type { DiskUsageSample, DiskIOSample } from '../../types'

export async function collectDiskUsage(): Promise<DiskUsageSample[]> {
  try {
    const fs = await si.fsSize()
    return fs
      .filter((d) => d.size > 0)
      .map((d) => ({
        fs: d.fs,
        mount: d.mount,
        size: d.size,
        used: d.used,
        free: d.size - d.used,
        percent: Math.round(((d.used / d.size) * 1000)) / 10
      }))
  } catch {
    return []
  }
}

export async function collectDiskIO(): Promise<DiskIOSample> {
  try {
    const io = await si.disksIO()
    return {
      rIO: io.rIO_sec ?? 0,
      wIO: io.wIO_sec ?? 0,
      rBytesSec: 0,
      wBytesSec: 0
    }
  } catch {
    return { rIO: 0, wIO: 0, rBytesSec: 0, wBytesSec: 0 }
  }
}
