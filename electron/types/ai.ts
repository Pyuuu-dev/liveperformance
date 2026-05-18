/**
 * Shared types for the AI / Recommendations subsystem.
 */

export type RecSeverity = 'info' | 'warning' | 'critical'
export type RecCategory =
  | 'cpu'
  | 'memory'
  | 'disk'
  | 'gpu'
  | 'cleanup'
  | 'startup'
  | 'gaming'

export interface RecAction {
  label: string
  intent:
    | 'ram-trim'
    | 'open-cleaner'
    | 'open-processes'
    | 'kill-pid'
    | 'open-startup'
    | 'open-disk'
    | 'gaming-toggle'
    | 'open-url'
    | 'open-optimize'
  payload?: Record<string, unknown>
}

export interface Recommendation {
  id: string
  ruleId: string
  category: RecCategory
  severity: RecSeverity
  title: string
  body: string
  evidence: string[]
  actions: RecAction[]
  /** Epoch ms when the rule first started matching. Used for sustained-condition checks. */
  firstMatchedAt: number
}

export interface SnapshotSlim {
  cpu: { usage: number; tempC: number | null; sustainedHigh: boolean }
  memory: { percent: number; usedBytes: number; totalBytes: number }
  gpus: Array<{
    index: number
    name: string
    vendor: string
    utilization: number | null
    tempC: number | null
    memUsedPct: number | null
  }>
  disks: Array<{ mount: string; percent: number; freeBytes: number; sizeBytes: number }>
  topProcesses: Array<{ pid: number; name: string; cpu: number; memBytes: number }>
  scanCache: Array<{ category: string; bytes: number; count: number }>
  startup: { enabledCount: number; total: number }
  gaming: { enabled: boolean; startedAt: number | null }
  ts: number
}

// ---- BYOK / LLM ----
export type AiProvider =
  | 'groq'
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'openrouter'
  | 'custom'

export interface AiProviderConfig {
  provider: AiProvider
  apiKey: string
  model?: string
  baseUrl?: string // for 'custom' (OpenAI-compatible) endpoints
}

export interface AiAskResult {
  ok: boolean
  text?: string
  error?: string
  provider?: AiProvider
  model?: string
  promptTokens?: number
  completionTokens?: number
}
