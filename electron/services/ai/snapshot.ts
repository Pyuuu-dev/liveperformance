import si from 'systeminformation'
import psList from 'ps-list'
import pidusage from 'pidusage'
import { listStartup } from '../startup'
import { getGamingModeStatus } from '../gaming'
import { scanCache as scanCacheTable } from '../db'
import type { SnapshotSlim } from '../../types/ai'
import type { CleanerCategoryId } from '../../types'

const CATEGORIES: CleanerCategoryId[] = [
  'user-temp',
  'browser-chrome',
  'browser-edge',
  'browser-firefox',
  'browser-brave',
  'thumbnails'
]

interface CpuHistory {
  samples: number[] // last N usage samples (push every collect)
  windowSize: number
}

const cpuHistory: CpuHistory = { samples: [], windowSize: 30 }

/**
 * Build a slim snapshot of the system. Re-uses the same primitives as the
 * monitor worker but is invoked from the main process on demand (not every tick).
 */
export async function buildSnapshot(): Promise<SnapshotSlim> {
  const [load, mem, tempInfo, fs, graphics] = await Promise.all([
    si.currentLoad().catch(() => null),
    si.mem().catch(() => null),
    si.cpuTemperature().catch(() => null),
    si.fsSize().catch(() => [] as any[]),
    si.graphics().catch(() => ({ controllers: [] as any }))
  ])

  const cpuUsage = load ? Math.round(load.currentLoad * 10) / 10 : 0
  cpuHistory.samples.push(cpuUsage)
  if (cpuHistory.samples.length > cpuHistory.windowSize) cpuHistory.samples.shift()
  // sustainedHigh = average over last window > 80
  const avg =
    cpuHistory.samples.reduce((a, x) => a + x, 0) / Math.max(1, cpuHistory.samples.length)
  const sustainedHigh = cpuHistory.samples.length >= 10 && avg >= 80

  const gpus = (graphics as any).controllers.map((c: any, i: number) => {
    const mUsed = typeof c.memoryUsed === 'number' ? c.memoryUsed : null
    const mTotal = typeof c.memoryTotal === 'number' ? c.memoryTotal : null
    const memUsedPct = mUsed != null && mTotal != null && mTotal > 0 ? (mUsed / mTotal) * 100 : null
    const vendor = (c.vendor ?? '').toLowerCase()
    let v = 'unknown'
    if (vendor.includes('nvidia')) v = 'nvidia'
    else if (vendor.includes('amd') || vendor.includes('advanced micro')) v = 'amd'
    else if (vendor.includes('intel')) v = 'intel'
    return {
      index: i,
      name: c.model ?? c.vendor ?? 'GPU',
      vendor: v,
      utilization: typeof c.utilizationGpu === 'number' ? c.utilizationGpu : null,
      tempC: typeof c.temperatureGpu === 'number' && c.temperatureGpu > 0 ? c.temperatureGpu : null,
      memUsedPct
    }
  })

  const disks = (fs as any[])
    .filter((d) => d.size > 0)
    .map((d) => ({
      mount: d.mount,
      percent: Math.round((d.used / d.size) * 1000) / 10,
      freeBytes: d.size - d.used,
      sizeBytes: d.size
    }))

  // Top processes (limited to keep cost low)
  let topProcesses: SnapshotSlim['topProcesses'] = []
  try {
    const list = await psList()
    const slice = list.slice(0, 200)
    let usage: Record<string, { cpu: number; memory: number }> = {}
    try {
      usage = (await pidusage(slice.map((p) => p.pid))) as any
    } catch {
      usage = {}
    }
    topProcesses = slice
      .map((p) => {
        const u = usage[String(p.pid)]
        return {
          pid: p.pid,
          name: p.name,
          cpu: u ? Math.round(u.cpu * 10) / 10 : 0,
          memBytes: u ? u.memory : 0
        }
      })
      .sort((a, b) => b.memBytes - a.memBytes)
      .slice(0, 5)
  } catch {
    topProcesses = []
  }

  // Cache categories
  const scanCache: SnapshotSlim['scanCache'] = []
  for (const cat of CATEGORIES) {
    const c = scanCacheTable.get(cat)
    if (c) scanCache.push({ category: cat, bytes: c.bytes, count: c.count })
  }

  // Startup count
  let startupEnabled = 0
  let startupTotal = 0
  try {
    const items = await listStartup()
    startupTotal = items.length
    startupEnabled = items.filter((x) => !x.disabled).length
  } catch {
    // ignore
  }

  const gamingStatus = getGamingModeStatus()

  return {
    cpu: {
      usage: cpuUsage,
      tempC: tempInfo && typeof tempInfo.main === 'number' && tempInfo.main > 0 ? tempInfo.main : null,
      sustainedHigh
    },
    memory: {
      percent: mem ? Math.round((mem.active / mem.total) * 1000) / 10 : 0,
      usedBytes: mem?.active ?? 0,
      totalBytes: mem?.total ?? 0
    },
    gpus,
    disks,
    topProcesses,
    scanCache,
    startup: { enabledCount: startupEnabled, total: startupTotal },
    gaming: { enabled: gamingStatus.enabled, startedAt: gamingStatus.startedAt },
    ts: Date.now()
  }
}
