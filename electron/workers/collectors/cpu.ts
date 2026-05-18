import si from 'systeminformation'
import osu from 'node-os-utils'
import type { CpuSample } from '../../types'

let lastTemp: number | null = null

export async function collectCpu(): Promise<CpuSample> {
  const [load, speed, tempInfo] = await Promise.all([
    si.currentLoad().catch(() => null),
    si.cpuCurrentSpeed().catch(() => null),
    si.cpuTemperature().catch(() => null)
  ])

  // Per-core via systeminformation
  const perCore = load?.cpus?.map((c) => Math.round((c.load ?? 0) * 10) / 10) ?? []
  const usage = load ? Math.round(load.currentLoad * 10) / 10 : 0

  let temp: number | null = null
  if (tempInfo && typeof tempInfo.main === 'number' && tempInfo.main > 0) {
    temp = Math.round(tempInfo.main * 10) / 10
    lastTemp = temp
  } else if (lastTemp !== null) {
    temp = lastTemp
  }

  // node-os-utils as quick cross-check (rare fallback)
  if (usage === 0 && perCore.length === 0) {
    try {
      const u = await osu.cpu.usage()
      return { usage: u, perCore: [], temperature: temp, speedGhz: null }
    } catch {
      // ignore
    }
  }

  return {
    usage,
    perCore,
    temperature: temp,
    speedGhz: speed?.avg ?? null
  }
}
