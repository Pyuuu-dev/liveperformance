import si from 'systeminformation'
import type { GpuSample } from '../../types'

export async function collectGpuFallback(): Promise<GpuSample[]> {
  try {
    const g = await si.graphics()
    return g.controllers.map((c, i) => {
      const vendor = (c.vendor ?? '').toLowerCase()
      let v: GpuSample['vendor'] = 'unknown'
      if (vendor.includes('nvidia')) v = 'nvidia'
      else if (vendor.includes('amd') || vendor.includes('advanced micro')) v = 'amd'
      else if (vendor.includes('intel')) v = 'intel'

      return {
        index: i,
        vendor: v,
        name: c.model ?? c.vendor ?? 'GPU',
        utilization: typeof c.utilizationGpu === 'number' ? c.utilizationGpu : null,
        memoryUsed:
          typeof c.memoryUsed === 'number' ? c.memoryUsed * 1024 * 1024 : null,
        memoryTotal:
          typeof c.memoryTotal === 'number' ? c.memoryTotal * 1024 * 1024 : null,
        temperature:
          typeof c.temperatureGpu === 'number' && c.temperatureGpu > 0
            ? c.temperatureGpu
            : null,
        powerDraw:
          typeof c.powerDraw === 'number' && c.powerDraw > 0 ? c.powerDraw : null,
        fanSpeed: null
      }
    })
  } catch {
    return []
  }
}
