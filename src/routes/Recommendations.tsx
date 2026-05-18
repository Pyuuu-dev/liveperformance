import React, { useEffect, useState, useCallback } from 'react'
import {
  Sparkles,
  AlertTriangle,
  AlertCircle,
  Info,
  RefreshCw,
  Send,
  Loader2,
  Wand2,
  Cpu,
  MemoryStick,
  HardDrive,
  Gpu,
  Trash2,
  Power,
  Gamepad2,
  ListTree
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Recommendation, AiAskResult } from '../../electron/types/ai'

const REFRESH_MS = 10_000

export default function Recommendations(): JSX.Element {
  const { t } = useTranslation()
  const [recs, setRecs] = useState<Recommendation[]>([])
  const [loading, setLoading] = useState(true)
  const [aiConfigured, setAiConfigured] = useState(false)
  const [aiProvider, setAiProvider] = useState<string | null>(null)
  const [askQuery, setAskQuery] = useState('')
  const [askResult, setAskResult] = useState<AiAskResult | null>(null)
  const [asking, setAsking] = useState(false)

  const refresh = useCallback(async () => {
    const r = await window.pulseops.ai.analyze()
    setRecs(r.recommendations)
    setLoading(false)
  }, [])

  useEffect(() => {
    void refresh()
    const t1 = setInterval(refresh, REFRESH_MS)
    return () => clearInterval(t1)
  }, [refresh])

  useEffect(() => {
    let m = true
    void window.pulseops.ai.status().then((s) => {
      if (!m) return
      setAiConfigured(s.configured)
      setAiProvider(s.provider)
    })
    return () => {
      m = false
    }
  }, [])

  async function ask(): Promise<void> {
    if (!askQuery.trim()) return
    setAsking(true)
    setAskResult(null)
    try {
      const r = await window.pulseops.ai.ask(askQuery, true)
      setAskResult(r)
    } finally {
      setAsking(false)
    }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <Wand2 size={20} className="text-accent" />
            Rekomendasi
          </h1>
          <p className="text-text-muted text-sm mt-1">
            Saran optimasi otomatis berdasarkan kondisi sistem saat ini.
          </p>
        </div>
        <button className="btn" onClick={refresh}>
          <RefreshCw size={14} />
          Refresh
        </button>
      </header>

      {loading ? (
        <div className="kpi-card text-text-muted text-[13px]">Menganalisis...</div>
      ) : recs.length === 0 ? (
        <div className="kpi-card border-success/30 bg-success/5 flex items-center gap-3">
          <Sparkles size={18} className="text-success" />
          <div>
            <div className="font-semibold">Sistem dalam kondisi sehat</div>
            <div className="text-[12px] text-text-muted">
              Tidak ada rekomendasi mendesak saat ini. Periksa kembali nanti.
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {recs.map((r) => (
            <RecCard key={r.id} rec={r} />
          ))}
        </div>
      )}

      <section className="kpi-card space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-[14px] font-semibold flex items-center gap-2">
            <Sparkles size={16} className="text-accent" />
            Tanya AI
          </div>
          {aiConfigured ? (
            <span className="text-[11px] uppercase tracking-wider text-success bg-success/10 px-2 py-0.5 rounded">
              {aiProvider} aktif
            </span>
          ) : (
            <span className="text-[11px] uppercase tracking-wider text-text-muted bg-surface-alt px-2 py-0.5 rounded">
              belum dikonfigurasi
            </span>
          )}
        </div>

        {!aiConfigured && (
          <div className="text-[12.5px] text-text-muted">
            Ingin tanya bebas seperti "kenapa CPU saya tinggi?" atau "apa yang harus saya tutup
            untuk free up RAM?". Tambahkan API key di{' '}
            <strong>Pengaturan → AI Provider</strong> (gratis tier tersedia di Groq / Gemini /
            OpenRouter).
          </div>
        )}

        {aiConfigured && (
          <>
            <div className="flex gap-2">
              <textarea
                rows={2}
                className="input flex-1 resize-none"
                placeholder='Contoh: "Mengapa RAM penuh padahal browser saja yang dibuka?"'
                value={askQuery}
                onChange={(e) => setAskQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) ask()
                }}
              />
              <button className="btn btn-primary self-stretch" disabled={asking} onClick={ask}>
                {asking ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                Kirim
              </button>
            </div>
            {askResult && (
              <div
                className={`text-[13px] p-3 rounded-lg border ${
                  askResult.ok
                    ? 'bg-surface-alt border-border'
                    : 'bg-danger/10 border-danger/40 text-danger'
                }`}
              >
                {askResult.ok ? (
                  <>
                    <div className="whitespace-pre-wrap leading-relaxed">{askResult.text}</div>
                    <div className="text-[11px] text-text-muted mt-2">
                      {askResult.provider}
                      {askResult.model ? ` · ${askResult.model}` : ''}
                      {askResult.promptTokens
                        ? ` · ${askResult.promptTokens}+${askResult.completionTokens ?? 0} tok`
                        : ''}
                    </div>
                  </>
                ) : (
                  <div>{askResult.error}</div>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  )
}

const SEV_TONE: Record<Recommendation['severity'], string> = {
  critical: 'border-danger/40 bg-danger/5',
  warning: 'border-warning/40 bg-warning/5',
  info: 'border-border'
}

const SEV_ICON: Record<Recommendation['severity'], React.ComponentType<any>> = {
  critical: AlertCircle,
  warning: AlertTriangle,
  info: Info
}

const SEV_COLOR: Record<Recommendation['severity'], string> = {
  critical: 'text-danger',
  warning: 'text-warning',
  info: 'text-accent'
}

const CAT_ICON: Record<Recommendation['category'], React.ComponentType<any>> = {
  cpu: Cpu,
  memory: MemoryStick,
  disk: HardDrive,
  gpu: Gpu,
  cleanup: Trash2,
  startup: Power,
  gaming: Gamepad2
}

function RecCard({ rec }: { rec: Recommendation }): JSX.Element {
  const SevIcon = SEV_ICON[rec.severity]
  const CatIcon = CAT_ICON[rec.category] ?? ListTree
  const [busy, setBusy] = useState<string | null>(null)

  async function runAction(actionLabel: string, intent: string, payload?: any): Promise<void> {
    setBusy(actionLabel)
    try {
      switch (intent) {
        case 'ram-trim': {
          const r = await window.pulseops.ram.trim()
          if (r.ok) {
            alert(`RAM Optimizer selesai. Bebas: ${(r.freedBytes / 1e6).toFixed(0)} MB`)
          } else {
            alert(`Gagal: ${r.error ?? 'unknown'}`)
          }
          break
        }
        case 'kill-pid': {
          if (!payload?.pid) break
          const ok = window.confirm(
            `Akhiri proses ${payload?.name ?? ''} (PID ${payload.pid})?`
          )
          if (!ok) break
          const r = await window.pulseops.process.kill(payload.pid)
          if (!r.ok) alert(r.error ?? 'Failed')
          break
        }
        case 'gaming-toggle': {
          const status = await window.pulseops.gaming.status()
          if (status.enabled) await window.pulseops.gaming.disable()
          else await window.pulseops.gaming.enable()
          break
        }
        default:
          await window.pulseops.ai.intent(intent, payload)
      }
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className={`kpi-card ${SEV_TONE[rec.severity]} space-y-3`}>
      <div className="flex items-start gap-3">
        <span
          className={`w-9 h-9 grid place-items-center rounded-lg bg-surface-alt ${SEV_COLOR[rec.severity]}`}
        >
          <SevIcon size={18} />
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <CatIcon size={13} className="text-text-muted" />
            <span className="text-[10.5px] uppercase tracking-wider text-text-muted">
              {rec.category}
            </span>
            <span
              className={`text-[10.5px] uppercase tracking-wider font-semibold ${SEV_COLOR[rec.severity]}`}
            >
              {rec.severity}
            </span>
          </div>
          <div className="text-[14px] font-semibold mt-1">{rec.title}</div>
          <div className="text-[13px] text-text-muted mt-1 leading-relaxed">{rec.body}</div>
          {rec.evidence.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {rec.evidence.map((e, i) => (
                <span
                  key={i}
                  className="text-[11px] px-2 py-0.5 rounded bg-surface-alt text-text-muted tabular"
                >
                  {e}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {rec.actions.length > 0 && (
        <div className="flex gap-2 flex-wrap pt-2 border-t border-border/60">
          {rec.actions.map((a, i) => (
            <button
              key={i}
              className="btn !py-1.5 text-[12.5px]"
              disabled={busy === a.label}
              onClick={() => runAction(a.label, a.intent, a.payload)}
            >
              {busy === a.label ? <Loader2 size={12} className="animate-spin" /> : null}
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
