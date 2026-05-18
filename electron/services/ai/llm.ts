import { net } from 'electron'
import type { AiAskResult, AiProvider, AiProviderConfig, SnapshotSlim } from '../../types/ai'
import { settings as settingsKv } from '../db'
import { logger } from '../logger'

/**
 * BYOK (Bring Your Own Key) LLM client.
 *
 * Privacy:
 *  - API key is stored encrypted-at-rest using Electron safeStorage when
 *    available; otherwise plain in SQLite (we surface this in Settings UI).
 *  - System snapshot sent to the provider is intentionally minimal (no PIDs,
 *    no usernames, no file paths) -- see redactSnapshot().
 *  - We never proxy through our own server. Requests go user -> provider directly.
 */

const KEY_PROVIDER = 'ai.provider'
const KEY_API_KEY = 'ai.apiKey'
const KEY_MODEL = 'ai.model'
const KEY_BASE_URL = 'ai.baseUrl'

const DEFAULT_MODELS: Record<AiProvider, string> = {
  groq: 'llama-3.3-70b-versatile',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-latest',
  gemini: 'gemini-1.5-flash',
  openrouter: 'meta-llama/llama-3.3-70b-instruct:free',
  custom: 'gpt-4o-mini'
}

const PROVIDER_BASE: Record<AiProvider, string> = {
  groq: 'https://api.groq.com/openai/v1',
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
  openrouter: 'https://openrouter.ai/api/v1',
  custom: ''
}

let safeStorage: typeof import('electron')['safeStorage'] | null = null
try {
  // safeStorage is only available after app ready; we lazy-load
  safeStorage = require('electron').safeStorage
} catch {
  safeStorage = null
}

function encrypt(value: string): string {
  if (!value) return ''
  if (safeStorage && safeStorage.isEncryptionAvailable()) {
    try {
      return 'enc:' + safeStorage.encryptString(value).toString('base64')
    } catch {
      // fall back to plain
    }
  }
  return 'plain:' + value
}

function decrypt(value: string): string {
  if (!value) return ''
  if (value.startsWith('enc:') && safeStorage) {
    try {
      const buf = Buffer.from(value.slice(4), 'base64')
      return safeStorage.decryptString(buf)
    } catch {
      return ''
    }
  }
  if (value.startsWith('plain:')) return value.slice(6)
  // legacy / direct
  return value
}

export function getConfig(): AiProviderConfig | null {
  const provider = settingsKv.get<AiProvider | ''>(KEY_PROVIDER, '' as any)
  const stored = settingsKv.get<string>(KEY_API_KEY, '')
  const apiKey = decrypt(stored)
  const model = settingsKv.get<string>(KEY_MODEL, '')
  const baseUrl = settingsKv.get<string>(KEY_BASE_URL, '')
  if (!provider || !apiKey) return null
  return {
    provider: provider as AiProvider,
    apiKey,
    model: model || DEFAULT_MODELS[provider as AiProvider],
    baseUrl: baseUrl || undefined
  }
}

export function setConfig(cfg: Partial<AiProviderConfig>): void {
  if (cfg.provider) settingsKv.set(KEY_PROVIDER, cfg.provider)
  if (typeof cfg.apiKey === 'string') {
    settingsKv.set(KEY_API_KEY, cfg.apiKey ? encrypt(cfg.apiKey) : '')
  }
  if (typeof cfg.model === 'string') settingsKv.set(KEY_MODEL, cfg.model)
  if (typeof cfg.baseUrl === 'string') settingsKv.set(KEY_BASE_URL, cfg.baseUrl)
}

export function clearConfig(): void {
  settingsKv.set(KEY_PROVIDER, '')
  settingsKv.set(KEY_API_KEY, '')
  settingsKv.set(KEY_MODEL, '')
  settingsKv.set(KEY_BASE_URL, '')
}

export function getStatus(): {
  configured: boolean
  provider: AiProvider | null
  model: string | null
  encrypted: boolean
} {
  const provider = settingsKv.get<AiProvider | ''>(KEY_PROVIDER, '' as any)
  const stored = settingsKv.get<string>(KEY_API_KEY, '')
  const model = settingsKv.get<string>(KEY_MODEL, '')
  return {
    configured: !!provider && !!stored,
    provider: provider ? (provider as AiProvider) : null,
    model: model || (provider ? DEFAULT_MODELS[provider as AiProvider] : null),
    encrypted: stored.startsWith('enc:')
  }
}

/**
 * Strip identifying info before sending to the model. Provider sees aggregated
 * numbers, not paths, PIDs, hostnames, or process command lines.
 */
function redactSnapshot(s: SnapshotSlim): unknown {
  return {
    cpu: { usage: s.cpu.usage, tempC: s.cpu.tempC, sustainedHigh: s.cpu.sustainedHigh },
    memory: {
      percent: s.memory.percent,
      usedGb: +(s.memory.usedBytes / 1e9).toFixed(2),
      totalGb: +(s.memory.totalBytes / 1e9).toFixed(2)
    },
    gpus: s.gpus.map((g) => ({
      vendor: g.vendor,
      name: g.name.replace(/[A-Z0-9]{4,}-[A-Z0-9-]+/g, ''), // drop GPU serial-like tokens
      utilization: g.utilization,
      tempC: g.tempC,
      vramUsedPct: g.memUsedPct != null ? Math.round(g.memUsedPct) : null
    })),
    disks: s.disks.map((d) => ({
      // mount letter only (C:, D:) -- not full path
      label: d.mount.match(/^[A-Z]:/i)?.[0] ?? '?',
      percent: d.percent,
      freeGb: +(d.freeBytes / 1e9).toFixed(2),
      sizeGb: +(d.sizeBytes / 1e9).toFixed(2)
    })),
    topProcesses: s.topProcesses.map((p) => ({
      // truncate to executable name, no command line
      name: p.name.split(/[\\/]/).pop()?.slice(0, 40),
      cpu: p.cpu,
      memMb: Math.round(p.memBytes / 1e6)
    })),
    cleanupCacheMb: Math.round(s.scanCache.reduce((a, c) => a + c.bytes, 0) / 1e6),
    startupApps: s.startup.enabledCount,
    gamingMode: s.gaming.enabled
  }
}

const SYSTEM_PROMPT = `Anda adalah asisten optimasi Windows untuk aplikasi PulseOps.
Berikan jawaban ringkas (3-6 kalimat), praktis, dan aman.
Aturan:
- Jangan menyarankan modifikasi registry yang berisiko, perintah hapus rekursif, atau perintah hapus path Windows penting.
- Saran cleanup harus selalu via Cleaner / Recycle Bin (bukan command rm).
- Kalau data tidak cukup, katakan secara jujur.
- Jawab dalam Bahasa Indonesia, kecuali user menulis dalam bahasa lain.
`

interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

function buildPrompt(userQuery: string, snapshot: SnapshotSlim | null): ChatMessage[] {
  const messages: ChatMessage[] = [{ role: 'system', content: SYSTEM_PROMPT }]
  if (snapshot) {
    messages.push({
      role: 'user',
      content:
        'Snapshot sistem (JSON, ter-redaksi):\n```json\n' +
        JSON.stringify(redactSnapshot(snapshot), null, 2) +
        '\n```\n\nPertanyaan saya: ' +
        userQuery
    })
  } else {
    messages.push({ role: 'user', content: userQuery })
  }
  return messages
}

interface FetchOpts {
  url: string
  headers: Record<string, string>
  body: unknown
}

function doFetch(opts: FetchOpts): Promise<{ ok: boolean; status: number; data: any; raw: string }> {
  return new Promise((resolve, reject) => {
    try {
      const request = net.request({
        method: 'POST',
        url: opts.url,
        useSessionCookies: false
      })
      for (const [k, v] of Object.entries(opts.headers)) request.setHeader(k, v)
      let chunks = ''
      let status = 0
      const timer = setTimeout(() => {
        request.abort()
        reject(new Error('LLM request timeout'))
      }, 30_000)
      request.on('response', (res) => {
        status = res.statusCode
        res.on('data', (b) => (chunks += b.toString()))
        res.on('end', () => {
          clearTimeout(timer)
          let data: any = null
          try {
            data = chunks ? JSON.parse(chunks) : null
          } catch {
            data = null
          }
          resolve({ ok: status >= 200 && status < 300, status, data, raw: chunks })
        })
        res.on('error', (err: any) => {
          clearTimeout(timer)
          reject(err)
        })
      })
      request.on('error', (err) => {
        clearTimeout(timer)
        reject(err)
      })
      request.write(JSON.stringify(opts.body))
      request.end()
    } catch (err) {
      reject(err)
    }
  })
}

async function callOpenAiCompatible(
  cfg: AiProviderConfig,
  baseUrl: string,
  messages: ChatMessage[],
  extraHeaders: Record<string, string> = {}
): Promise<AiAskResult> {
  const url = `${baseUrl}/chat/completions`
  const body = {
    model: cfg.model || DEFAULT_MODELS[cfg.provider],
    messages,
    temperature: 0.3,
    max_tokens: 700
  }
  const r = await doFetch({
    url,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
      ...extraHeaders
    },
    body
  })
  if (!r.ok) {
    return {
      ok: false,
      provider: cfg.provider,
      error:
        r.data?.error?.message ??
        r.data?.message ??
        `HTTP ${r.status}: ${r.raw.slice(0, 200)}`
    }
  }
  const text =
    r.data?.choices?.[0]?.message?.content ?? r.data?.choices?.[0]?.text ?? ''
  return {
    ok: true,
    text: typeof text === 'string' ? text : JSON.stringify(text),
    provider: cfg.provider,
    model: cfg.model,
    promptTokens: r.data?.usage?.prompt_tokens,
    completionTokens: r.data?.usage?.completion_tokens
  }
}

async function callAnthropic(cfg: AiProviderConfig, messages: ChatMessage[]): Promise<AiAskResult> {
  const url = `${PROVIDER_BASE.anthropic}/messages`
  const sys = messages.find((m) => m.role === 'system')?.content ?? SYSTEM_PROMPT
  const userMessages = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({ role: m.role, content: m.content }))
  const body = {
    model: cfg.model || DEFAULT_MODELS.anthropic,
    max_tokens: 700,
    temperature: 0.3,
    system: sys,
    messages: userMessages
  }
  const r = await doFetch({
    url,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': cfg.apiKey,
      'anthropic-version': '2023-06-01'
    },
    body
  })
  if (!r.ok) {
    return {
      ok: false,
      provider: 'anthropic',
      error: r.data?.error?.message ?? `HTTP ${r.status}: ${r.raw.slice(0, 200)}`
    }
  }
  const text = r.data?.content?.[0]?.text ?? ''
  return {
    ok: true,
    text,
    provider: 'anthropic',
    model: cfg.model,
    promptTokens: r.data?.usage?.input_tokens,
    completionTokens: r.data?.usage?.output_tokens
  }
}

async function callGemini(cfg: AiProviderConfig, messages: ChatMessage[]): Promise<AiAskResult> {
  const model = cfg.model || DEFAULT_MODELS.gemini
  const url = `${PROVIDER_BASE.gemini}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`
  const sys = messages.find((m) => m.role === 'system')?.content ?? SYSTEM_PROMPT
  const userText = messages
    .filter((m) => m.role !== 'system')
    .map((m) => m.content)
    .join('\n\n')
  const body = {
    systemInstruction: { parts: [{ text: sys }] },
    contents: [{ role: 'user', parts: [{ text: userText }] }],
    generationConfig: { temperature: 0.3, maxOutputTokens: 700 }
  }
  const r = await doFetch({
    url,
    headers: { 'Content-Type': 'application/json' },
    body
  })
  if (!r.ok) {
    return {
      ok: false,
      provider: 'gemini',
      error: r.data?.error?.message ?? `HTTP ${r.status}: ${r.raw.slice(0, 200)}`
    }
  }
  const text = r.data?.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
  return {
    ok: true,
    text,
    provider: 'gemini',
    model,
    promptTokens: r.data?.usageMetadata?.promptTokenCount,
    completionTokens: r.data?.usageMetadata?.candidatesTokenCount
  }
}

export async function ask(query: string, snapshot: SnapshotSlim | null): Promise<AiAskResult> {
  const cfg = getConfig()
  if (!cfg) {
    return { ok: false, error: 'AI belum dikonfigurasi. Tambahkan API key di Pengaturan.' }
  }
  const messages = buildPrompt(query, snapshot)
  try {
    switch (cfg.provider) {
      case 'groq':
        return await callOpenAiCompatible(cfg, PROVIDER_BASE.groq, messages)
      case 'openai':
        return await callOpenAiCompatible(cfg, PROVIDER_BASE.openai, messages)
      case 'openrouter':
        return await callOpenAiCompatible(cfg, PROVIDER_BASE.openrouter, messages, {
          'HTTP-Referer': 'https://github.com/Pyuuu-dev/liveperformance',
          'X-Title': 'PulseOps'
        })
      case 'custom':
        if (!cfg.baseUrl) return { ok: false, error: 'Custom provider butuh Base URL.' }
        return await callOpenAiCompatible(cfg, cfg.baseUrl.replace(/\/$/, ''), messages)
      case 'anthropic':
        return await callAnthropic(cfg, messages)
      case 'gemini':
        return await callGemini(cfg, messages)
      default:
        return { ok: false, error: 'Provider tidak dikenal.' }
    }
  } catch (err) {
    logger().warn({ err: (err as Error).message }, 'ai.ask failed')
    return { ok: false, error: (err as Error).message }
  }
}

/** Lightweight ping to verify key/model works. */
export async function testConnection(): Promise<AiAskResult> {
  return ask('Halo, balas dengan "PulseOps OK" jika koneksi berhasil.', null)
}
