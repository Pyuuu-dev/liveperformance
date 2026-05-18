import type { Recommendation, SnapshotSlim, RecSeverity } from '../../types/ai'

/**
 * Rule definitions for the on-device, deterministic recommender.
 *
 * Design notes:
 *  - `match` returns true when the snapshot satisfies the rule's condition.
 *  - Sustained conditions are tracked outside this file (engine.ts) using
 *    `firstMatchedAt`. We don't want each rule maintaining its own state.
 *  - Each rule produces ONE recommendation. The engine deduplicates by ruleId
 *    so we never get N copies for transient blips.
 */

export interface Rule {
  id: string
  category: Recommendation['category']
  severity: RecSeverity
  /** Minimum match duration (ms) before the rule is allowed to fire. Defaults to 0. */
  sustainedMs?: number
  match: (s: SnapshotSlim) => boolean
  build: (s: SnapshotSlim) => Omit<Recommendation, 'id' | 'ruleId' | 'firstMatchedAt'>
}

function fmtBytes(n: number): string {
  if (n >= 1e12) return (n / 1e12).toFixed(1) + ' TB'
  if (n >= 1e9) return (n / 1e9).toFixed(1) + ' GB'
  if (n >= 1e6) return (n / 1e6).toFixed(0) + ' MB'
  if (n >= 1e3) return (n / 1e3).toFixed(0) + ' KB'
  return n + ' B'
}

export const RULES: Rule[] = [
  {
    id: 'cpu-sustained-high',
    category: 'cpu',
    severity: 'warning',
    sustainedMs: 60_000,
    match: (s) => s.cpu.usage >= 85 || s.cpu.sustainedHigh,
    build: (s) => {
      const top = s.topProcesses[0]
      return {
        category: 'cpu',
        severity: 'warning',
        title: 'CPU bekerja keras lebih dari 1 menit',
        body: top
          ? `Beban CPU di sekitar ${s.cpu.usage.toFixed(0)}%. Proses paling boros: ${top.name} (${top.cpu.toFixed(1)}%).`
          : `Beban CPU di sekitar ${s.cpu.usage.toFixed(0)}%. Periksa Tab Proses untuk melihat siapa pelakunya.`,
        evidence: [`CPU ${s.cpu.usage.toFixed(0)}%`, ...(top ? [`${top.name} ${top.cpu.toFixed(1)}%`] : [])],
        actions: [{ label: 'Lihat Proses', intent: 'open-processes' }]
      }
    }
  },
  {
    id: 'cpu-overheat',
    category: 'cpu',
    severity: 'critical',
    sustainedMs: 30_000,
    match: (s) => typeof s.cpu.tempC === 'number' && s.cpu.tempC >= 90,
    build: (s) => ({
      category: 'cpu',
      severity: 'critical',
      title: 'Suhu CPU tinggi',
      body: `Suhu CPU ${s.cpu.tempC?.toFixed(0)}°C. Periksa ventilasi laptop / radiator dan kurangi beban.`,
      evidence: [`Suhu ${s.cpu.tempC?.toFixed(0)}°C`],
      actions: [
        { label: 'Lihat Proses', intent: 'open-processes' },
        { label: 'Optimasi', intent: 'open-optimize' }
      ]
    })
  },
  {
    id: 'mem-near-full',
    category: 'memory',
    severity: 'warning',
    match: (s) => s.memory.percent >= 90 && s.memory.percent < 96,
    build: (s) => ({
      category: 'memory',
      severity: 'warning',
      title: 'RAM hampir penuh',
      body: `RAM terpakai ${s.memory.percent.toFixed(0)}% (${fmtBytes(s.memory.usedBytes)} dari ${fmtBytes(s.memory.totalBytes)}). Coba RAM Optimizer atau tutup aplikasi yang tidak terpakai.`,
      evidence: [`RAM ${s.memory.percent.toFixed(0)}%`],
      actions: [
        { label: 'Trim RAM', intent: 'ram-trim' },
        { label: 'Lihat Proses', intent: 'open-processes' }
      ]
    })
  },
  {
    id: 'mem-critical',
    category: 'memory',
    severity: 'critical',
    match: (s) => s.memory.percent >= 96,
    build: (s) => ({
      category: 'memory',
      severity: 'critical',
      title: 'RAM hampir habis',
      body: `RAM terpakai ${s.memory.percent.toFixed(0)}%. Sistem sangat dekat ke swap berat. Tutup aplikasi besar atau jalankan RAM Optimizer.`,
      evidence: [`RAM ${s.memory.percent.toFixed(0)}%`],
      actions: [
        { label: 'Trim RAM', intent: 'ram-trim' },
        { label: 'Lihat Proses', intent: 'open-processes' }
      ]
    })
  },
  {
    id: 'mem-leaky-process',
    category: 'memory',
    severity: 'warning',
    match: (s) => {
      const top = s.topProcesses[0]
      if (!top || s.memory.totalBytes === 0) return false
      return top.memBytes / s.memory.totalBytes >= 0.3
    },
    build: (s) => {
      const top = s.topProcesses[0]
      const pct = ((top.memBytes / s.memory.totalBytes) * 100).toFixed(0)
      return {
        category: 'memory',
        severity: 'warning',
        title: `${top.name} memakai banyak RAM`,
        body: `${top.name} sendiri memakai ${pct}% RAM (${fmtBytes(top.memBytes)}). Pertimbangkan tutup atau restart.`,
        evidence: [`${top.name} ${pct}%`, `PID ${top.pid}`],
        actions: [
          { label: `Akhiri ${top.name}`, intent: 'kill-pid', payload: { pid: top.pid, name: top.name } },
          { label: 'Lihat Proses', intent: 'open-processes' }
        ]
      }
    }
  },
  {
    id: 'disk-low',
    category: 'disk',
    severity: 'warning',
    match: (s) =>
      s.disks.some((d) => d.percent >= 90 && (d.freeBytes < 5e9 || d.percent < 97)),
    build: (s) => {
      const d = s.disks.find((x) => x.percent >= 90)!
      const freed = s.scanCache.reduce((a, c) => a + c.bytes, 0)
      return {
        category: 'disk',
        severity: 'warning',
        title: `Disk ${d.mount} menipis`,
        body: `${d.mount} terpakai ${d.percent.toFixed(0)}% (sisa ${fmtBytes(d.freeBytes)}). ${freed > 0 ? `Cleaner mendeteksi ~${fmtBytes(freed)} bisa dibebaskan.` : 'Jalankan Cleaner untuk membebaskan ruang.'}`,
        evidence: [`${d.mount} ${d.percent.toFixed(0)}%`, `Sisa ${fmtBytes(d.freeBytes)}`],
        actions: [{ label: 'Buka Cleaner', intent: 'open-cleaner' }]
      }
    }
  },
  {
    id: 'disk-critical',
    category: 'disk',
    severity: 'critical',
    match: (s) => s.disks.some((d) => d.percent >= 97 || d.freeBytes < 1e9),
    build: (s) => {
      const d =
        s.disks.find((x) => x.percent >= 97) ?? s.disks.find((x) => x.freeBytes < 1e9)!
      return {
        category: 'disk',
        severity: 'critical',
        title: `Disk ${d.mount} kritis`,
        body: `${d.mount} hampir habis (sisa ${fmtBytes(d.freeBytes)}). Windows mungkin tidak bisa update / install. Bersihkan segera.`,
        evidence: [`${d.mount} ${d.percent.toFixed(0)}%`, `Sisa ${fmtBytes(d.freeBytes)}`],
        actions: [{ label: 'Quick Clean', intent: 'open-cleaner', payload: { quick: true } }]
      }
    }
  },
  {
    id: 'gpu-overheat',
    category: 'gpu',
    severity: 'warning',
    sustainedMs: 30_000,
    match: (s) => s.gpus.some((g) => typeof g.tempC === 'number' && g.tempC >= 85),
    build: (s) => {
      const g = s.gpus.find((x) => typeof x.tempC === 'number' && x.tempC >= 85)!
      return {
        category: 'gpu',
        severity: 'warning',
        title: `Suhu GPU tinggi (${g.name})`,
        body: `${g.name} di ${g.tempC?.toFixed(0)}°C. Pertimbangkan FPS cap, undervolt, atau periksa fan.`,
        evidence: [`${g.name}`, `${g.tempC?.toFixed(0)}°C`],
        actions: []
      }
    }
  },
  {
    id: 'gpu-vram-near-full',
    category: 'gpu',
    severity: 'info',
    match: (s) => s.gpus.some((g) => typeof g.memUsedPct === 'number' && g.memUsedPct >= 92),
    build: (s) => {
      const g = s.gpus.find((x) => typeof x.memUsedPct === 'number' && x.memUsedPct! >= 92)!
      return {
        category: 'gpu',
        severity: 'info',
        title: `VRAM hampir penuh (${g.name})`,
        body: `VRAM terpakai ${g.memUsedPct?.toFixed(0)}%. Tekstur game / app berat bisa swap dan menurunkan FPS.`,
        evidence: [`${g.name}`, `VRAM ${g.memUsedPct?.toFixed(0)}%`],
        actions: []
      }
    }
  },
  {
    id: 'cleanup-stale',
    category: 'cleanup',
    severity: 'info',
    match: (s) => s.scanCache.reduce((a, c) => a + c.bytes, 0) >= 1e9,
    build: (s) => {
      const total = s.scanCache.reduce((a, c) => a + c.bytes, 0)
      return {
        category: 'cleanup',
        severity: 'info',
        title: 'Cache menumpuk',
        body: `Cache temp & browser yang terdeteksi sekitar ${fmtBytes(total)}. Jalankan Quick Clean untuk merapihkan.`,
        evidence: [`~${fmtBytes(total)} cache`],
        actions: [{ label: 'Quick Clean', intent: 'open-cleaner', payload: { quick: true } }]
      }
    }
  },
  {
    id: 'startup-bloat',
    category: 'startup',
    severity: 'info',
    match: (s) => s.startup.enabledCount >= 12,
    build: (s) => ({
      category: 'startup',
      severity: 'info',
      title: 'Banyak aplikasi startup',
      body: `${s.startup.enabledCount} aplikasi aktif saat boot. Mengurangi bisa mempercepat startup Windows.`,
      evidence: [`${s.startup.enabledCount} startup aktif`],
      actions: [{ label: 'Atur Startup', intent: 'open-startup' }]
    })
  },
  {
    id: 'gaming-mode-stale',
    category: 'gaming',
    severity: 'info',
    match: (s) => {
      if (!s.gaming.enabled || !s.gaming.startedAt) return false
      return Date.now() - s.gaming.startedAt > 6 * 3600_000
    },
    build: (s) => ({
      category: 'gaming',
      severity: 'info',
      title: 'Gaming Mode aktif > 6 jam',
      body: `Gaming Mode menurunkan prioritas aplikasi background. Kalau sudah selesai gaming, matikan supaya browser/sync dapat resource normal lagi.`,
      evidence: [`Aktif sejak ${s.gaming.startedAt ? new Date(s.gaming.startedAt).toLocaleTimeString() : '-'}`],
      actions: [{ label: 'Matikan Gaming Mode', intent: 'gaming-toggle' }]
    })
  }
]
