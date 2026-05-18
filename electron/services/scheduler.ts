import { logger } from './logger'
import { settings as settingsKv } from './db'
import { scan, execute } from './cleaner'
import type { CleanerCategoryId } from '../types'

/**
 * Auto-cleanup scheduler. Runs in the main process while the app is open.
 * Persists configuration in the `settings` KV table under key `auto-cleanup`.
 *
 * Scope (Phase 2): only "safe" cleaning -- user temp + browser caches + thumbnails.
 * No admin-required categories are scheduled to avoid surprise UAC popups.
 */

interface ScheduleConfig {
  enabled: boolean
  intervalHours: number // 6 / 12 / 24
  categories: CleanerCategoryId[]
  lastRunAt: number | null
}

const KEY = 'auto-cleanup'

const DEFAULT_CONFIG: ScheduleConfig = {
  enabled: false,
  intervalHours: 24,
  categories: [
    'user-temp',
    'browser-chrome',
    'browser-edge',
    'browser-firefox',
    'browser-brave',
    'thumbnails'
  ],
  lastRunAt: null
}

let timer: NodeJS.Timeout | null = null
let running = false

export function getConfig(): ScheduleConfig {
  return { ...DEFAULT_CONFIG, ...settingsKv.get<Partial<ScheduleConfig>>(KEY, {}) }
}

export function setConfig(patch: Partial<ScheduleConfig>): ScheduleConfig {
  const next = { ...getConfig(), ...patch }
  settingsKv.set(KEY, next)
  applyState()
  return next
}

function applyState(): void {
  const cfg = getConfig()
  if (timer) {
    clearInterval(timer)
    timer = null
  }
  if (!cfg.enabled) return
  // Tick every 5 minutes; check whether a full interval has elapsed.
  timer = setInterval(maybeRun, 5 * 60 * 1000)
  // Also run once shortly after startup when due.
  setTimeout(maybeRun, 30_000)
}

async function maybeRun(): Promise<void> {
  if (running) return
  const cfg = getConfig()
  if (!cfg.enabled) return
  const now = Date.now()
  const due = !cfg.lastRunAt || now - cfg.lastRunAt >= cfg.intervalHours * 3600_000
  if (!due) return
  await runOnce()
}

export async function runOnce(): Promise<{ ok: boolean; bytesFreed: number; filesCount: number }> {
  if (running) return { ok: false, bytesFreed: 0, filesCount: 0 }
  running = true
  try {
    const cfg = getConfig()
    logger().info({ categories: cfg.categories }, 'auto-cleanup starting')
    const report = await scan(cfg.categories)
    const ids = report.items.filter((i) => !i.protected).map((i) => i.id)
    const r = await execute(report.items, ids, 'recycle')
    const filesCount = r.results.reduce((a, x) => a + x.filesCount, 0)
    setConfig({ lastRunAt: Date.now() })
    logger().info(
      { freed: r.totalBytes, filesCount, ok: r.ok },
      'auto-cleanup finished'
    )
    return { ok: r.ok, bytesFreed: r.totalBytes, filesCount }
  } catch (err) {
    logger().error({ err: (err as Error).message }, 'auto-cleanup failed')
    return { ok: false, bytesFreed: 0, filesCount: 0 }
  } finally {
    running = false
  }
}

export function init(): void {
  applyState()
}

export function stop(): void {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}
