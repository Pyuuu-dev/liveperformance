import { Notification, app } from 'electron'
import path from 'path'
import { logger } from './logger'

interface AlertRule {
  id: string
  metric: 'cpu' | 'memory' | 'disk' | 'gpu-temp'
  threshold: number
  cooldownMs: number
  message: string
}

const DEFAULT_RULES: AlertRule[] = [
  {
    id: 'cpu-90',
    metric: 'cpu',
    threshold: 90,
    cooldownMs: 5 * 60_000,
    message: 'CPU di atas 90% selama beberapa saat'
  },
  {
    id: 'mem-90',
    metric: 'memory',
    threshold: 90,
    cooldownMs: 5 * 60_000,
    message: 'RAM hampir penuh (>90%)'
  },
  {
    id: 'disk-92',
    metric: 'disk',
    threshold: 92,
    cooldownMs: 30 * 60_000,
    message: 'Disk hampir penuh (>92%)'
  },
  {
    id: 'gpu-temp-85',
    metric: 'gpu-temp',
    threshold: 85,
    cooldownMs: 5 * 60_000,
    message: 'Suhu GPU di atas 85°C — pertimbangkan menurunkan beban'
  }
]

interface AlertState {
  enabled: boolean
  rules: AlertRule[]
  lastFired: Map<string, number>
  // For sustained-condition logic: how many consecutive ticks were over threshold
  consecutive: Map<string, number>
}

const state: AlertState = {
  enabled: true,
  rules: DEFAULT_RULES,
  lastFired: new Map(),
  consecutive: new Map()
}

const SUSTAINED_TICKS = 5 // ~5s for fast tick metrics, ~10s for slow tick

function fire(rule: AlertRule, value: number): void {
  if (!Notification.isSupported()) return
  const title = '⚠ PulseOps'
  const body = `${rule.message} (${value.toFixed(0)}${rule.metric === 'gpu-temp' ? '°C' : '%'})`
  try {
    const n = new Notification({
      title,
      body,
      silent: false,
      timeoutType: 'default'
    })
    n.show()
    logger().info({ ruleId: rule.id, value }, 'alert fired')
  } catch (err) {
    logger().warn({ err: (err as Error).message }, 'failed to show notification')
  }
}

function evaluate(metric: AlertRule['metric'], value: number): void {
  if (!state.enabled) return
  for (const rule of state.rules) {
    if (rule.metric !== metric) continue
    const over = value >= rule.threshold
    const prev = state.consecutive.get(rule.id) ?? 0
    const now = Date.now()
    const last = state.lastFired.get(rule.id) ?? 0

    if (over) {
      const next = prev + 1
      state.consecutive.set(rule.id, next)
      if (next >= SUSTAINED_TICKS && now - last >= rule.cooldownMs) {
        fire(rule, value)
        state.lastFired.set(rule.id, now)
      }
    } else {
      state.consecutive.set(rule.id, 0)
    }
  }
}

export function processFastTick(payload: any): void {
  if (!payload) return
  if (typeof payload.cpu?.usage === 'number') evaluate('cpu', payload.cpu.usage)
  if (typeof payload.memory?.percent === 'number') evaluate('memory', payload.memory.percent)
  for (const g of payload.gpus ?? []) {
    if (typeof g?.temperature === 'number') evaluate('gpu-temp', g.temperature)
  }
}

export function processSlowTick(payload: any): void {
  if (!payload) return
  for (const d of payload.diskUsage ?? []) {
    if (typeof d?.percent === 'number') evaluate('disk', d.percent)
  }
}

export function setEnabled(b: boolean): void {
  state.enabled = b
  if (!b) state.consecutive.clear()
}

export function isEnabled(): boolean {
  return state.enabled
}
