import psList from 'ps-list'
import pidusage from 'pidusage'
import type { ProcessSample } from '../../types'

export async function collectTopProcesses(limit = 15): Promise<ProcessSample[]> {
  try {
    const list = await psList()
    if (list.length === 0) return []

    // Sample CPU/memory via pidusage in batches (max 200 pids per call to avoid heavy overhead)
    const pids = list.slice(0, 200).map((p) => p.pid)
    let usage: Record<string, { cpu: number; memory: number }> = {}
    try {
      usage = (await pidusage(pids)) as any
    } catch {
      usage = {}
    }

    const enriched = list
      .slice(0, 200)
      .map((p) => {
        const u = usage[String(p.pid)]
        return {
          pid: p.pid,
          name: p.name,
          cpu: u ? Math.round(u.cpu * 10) / 10 : 0,
          memory: u ? u.memory : 0,
          user: (p as any).uid?.toString?.() ?? null,
          command: p.cmd ?? null
        } as ProcessSample
      })
      .sort((a, b) => b.cpu - a.cpu || b.memory - a.memory)
      .slice(0, limit)

    return enriched
  } catch {
    return []
  }
}
