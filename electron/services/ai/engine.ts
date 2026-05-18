import crypto from 'crypto'
import type { Recommendation, SnapshotSlim } from '../../types/ai'
import { RULES, type Rule } from './rules'

interface MatchState {
  /** When the rule first started matching in the current streak. */
  firstMatchedAt: number | null
  /** Last time the rule emitted a recommendation -- used for cooldown. */
  lastEmittedAt: number
}

const STATE = new Map<string, MatchState>()

const COOLDOWN_MS = 30_000 // re-emit at most every 30s per rule (avoid log spam)

function id(ruleId: string, snapshotTs: number): string {
  return crypto.createHash('sha1').update(`${ruleId}-${snapshotTs}`).digest('hex').slice(0, 12)
}

function getState(ruleId: string): MatchState {
  let st = STATE.get(ruleId)
  if (!st) {
    st = { firstMatchedAt: null, lastEmittedAt: 0 }
    STATE.set(ruleId, st)
  }
  return st
}

/**
 * Run all rules against the snapshot. Sustained-condition rules require the
 * match to persist for `sustainedMs` before we emit a recommendation.
 *
 * Returns the current set of recommendations (deduped by ruleId).
 */
export function analyze(snapshot: SnapshotSlim): Recommendation[] {
  const out: Recommendation[] = []
  const now = snapshot.ts || Date.now()

  for (const rule of RULES) {
    const state = getState(rule.id)
    let matched = false
    try {
      matched = rule.match(snapshot)
    } catch {
      matched = false
    }

    if (!matched) {
      state.firstMatchedAt = null
      continue
    }

    if (state.firstMatchedAt == null) state.firstMatchedAt = now
    const sustained = rule.sustainedMs ?? 0
    if (now - state.firstMatchedAt < sustained) continue

    if (now - state.lastEmittedAt < COOLDOWN_MS) {
      // still report it (UI keeps showing) but don't re-build the body
      // We re-build anyway since the cost is trivial; cooldown is only relevant
      // for things like notification firing (handled elsewhere).
    }
    state.lastEmittedAt = now

    let built: Omit<Recommendation, 'id' | 'ruleId' | 'firstMatchedAt'>
    try {
      built = rule.build(snapshot)
    } catch {
      continue
    }

    out.push({
      ...built,
      id: id(rule.id, now),
      ruleId: rule.id,
      firstMatchedAt: state.firstMatchedAt
    })
  }

  // Sort by severity (critical -> warning -> info), stable for same severity
  const order: Record<string, number> = { critical: 0, warning: 1, info: 2 }
  out.sort((a, b) => order[a.severity] - order[b.severity])
  // Cap to 5 cards to avoid overwhelming the UI; the Settings page can show all later.
  return out.slice(0, 5)
}

/** For debugging / explainability. Returns the rule definition + current match state. */
export function explainRule(ruleId: string): {
  rule: Rule | null
  state: MatchState | null
} {
  const rule = RULES.find((r) => r.id === ruleId) ?? null
  const state = STATE.get(ruleId) ?? null
  return { rule, state }
}

export function resetEngineState(): void {
  STATE.clear()
}
