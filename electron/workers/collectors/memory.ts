import si from 'systeminformation'
import type { MemorySample } from '../../types'

export async function collectMemory(): Promise<MemorySample> {
  const m = await si.mem()
  const used = m.active // active = used excluding cache (more accurate "in use")
  const total = m.total
  return {
    total,
    used,
    free: total - used,
    swapTotal: m.swaptotal,
    swapUsed: m.swapused,
    percent: total > 0 ? Math.round((used / total) * 1000) / 10 : 0
  }
}
