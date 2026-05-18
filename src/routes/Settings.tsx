import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSettingsStore } from '../store/settings'
import { Sun, Moon, Monitor, Bell, Clock, Sparkles, Eye, EyeOff, Loader2, KeyRound } from 'lucide-react'
import { formatBytes } from '../lib/format'
import type { SchedulerConfig, AiProvider, AiAskResult } from '../../electron/types'

interface AiStatus {
  configured: boolean
  provider: AiProvider | null
  model: string | null
  encrypted: boolean
}

const PROVIDER_LABELS: Record<AiProvider, string> = {
  groq: 'Groq (Llama / Mixtral) — gratis tier',
  gemini: 'Google Gemini Flash — gratis tier',
  openrouter: 'OpenRouter (multi-model)',
  openai: 'OpenAI (gpt-4o-mini, dst)',
  anthropic: 'Anthropic Claude Haiku',
  custom: 'Custom (OpenAI-compatible)'
}

const PROVIDER_DEFAULT_MODEL: Record<AiProvider, string> = {
  groq: 'llama-3.3-70b-versatile',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-latest',
  gemini: 'gemini-1.5-flash',
  openrouter: 'meta-llama/llama-3.3-70b-instruct:free',
  custom: 'gpt-4o-mini'
}

export default function Settings(): JSX.Element {
  const { t, i18n } = useTranslation()
  const settings = useSettingsStore((s) => s.settings)
  const patch = useSettingsStore((s) => s.patch)
  const [version, setVersion] = useState('1.0.0')
  const [fallback, setFallback] = useState(false)
  const [notifEnabled, setNotifEnabled] = useState(true)
  const [scheduler, setScheduler] = useState<SchedulerConfig | null>(null)
  const [runningSchedule, setRunningSchedule] = useState(false)
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null)
  const [aiProvider, setAiProvider] = useState<AiProvider>('groq')
  const [aiKey, setAiKey] = useState('')
  const [aiModel, setAiModel] = useState('')
  const [aiBaseUrl, setAiBaseUrl] = useState('')
  const [aiKeyVisible, setAiKeyVisible] = useState(false)
  const [aiTesting, setAiTesting] = useState(false)
  const [aiTestResult, setAiTestResult] = useState<AiAskResult | null>(null)
  const [aiSaving, setAiSaving] = useState(false)

  useEffect(() => {
    let mounted = true
    void window.pulseops.system.appVersion().then((v) => {
      if (mounted && typeof v === 'string') setVersion(v)
    })
    void window.pulseops.system.portableFallback().then((r) => {
      if (mounted && r) setFallback(r.fallback)
    })
    void window.pulseops.notifications.isEnabled().then((b) => {
      if (mounted) setNotifEnabled(b)
    })
    void window.pulseops.scheduler.get().then((c) => {
      if (mounted) setScheduler(c)
    })
    void window.pulseops.ai.status().then((s) => {
      if (!mounted) return
      setAiStatus(s)
      if (s.provider) {
        setAiProvider(s.provider)
        if (s.model) setAiModel(s.model)
      }
    })
    return () => {
      mounted = false
    }
  }, [])

  if (!settings) return <div className="text-text-muted">Loading...</div>

  return (
    <div className="space-y-5 animate-fade-in max-w-2xl">
      <header>
        <h1 className="text-2xl font-semibold">{t('settings.title')}</h1>
      </header>

      <Section title={t('settings.appearance')}>
        <Row label={t('settings.theme')}>
          <div className="flex gap-2">
            <ThemeBtn
              active={settings.theme === 'dark'}
              onClick={() => patch({ theme: 'dark' })}
            >
              <Moon size={14} /> {t('settings.themes.dark')}
            </ThemeBtn>
            <ThemeBtn
              active={settings.theme === 'light'}
              onClick={() => patch({ theme: 'light' })}
            >
              <Sun size={14} /> {t('settings.themes.light')}
            </ThemeBtn>
          </div>
        </Row>

        <Row label={t('settings.language')}>
          <select
            className="input !w-auto"
            value={settings.locale}
            onChange={(e) => {
              const lng = e.target.value as 'id' | 'en'
              patch({ locale: lng })
              i18n.changeLanguage(lng)
            }}
          >
            <option value="id">{t('settings.languages.id')}</option>
            <option value="en">{t('settings.languages.en')}</option>
          </select>
        </Row>
      </Section>

      <Section title={t('settings.system')}>
        <Row label={t('settings.closeToTray')}>
          <Toggle
            checked={settings.closeToTray}
            onChange={(v) => patch({ closeToTray: v })}
          />
        </Row>
        <Row label={t('settings.widget')}>
          <button
            className="btn"
            onClick={() => window.pulseops.widget.toggle()}
          >
            <Monitor size={14} />
            {t('actions.toggleWidget')}
          </button>
        </Row>
        <Row label="Notifikasi peringatan (CPU/RAM/Disk/GPU)">
          <Toggle
            checked={notifEnabled}
            onChange={async (v) => {
              setNotifEnabled(v)
              await window.pulseops.notifications.setEnabled(v)
            }}
          />
        </Row>
      </Section>

      <Section title="Auto Cleanup">
        {scheduler && (
          <>
            <Row label="Aktifkan auto cleanup">
              <Toggle
                checked={scheduler.enabled}
                onChange={async (v) => {
                  const next = await window.pulseops.scheduler.set({ enabled: v })
                  setScheduler(next)
                }}
              />
            </Row>
            <Row label="Interval">
              <select
                className="input !w-auto"
                value={scheduler.intervalHours}
                disabled={!scheduler.enabled}
                onChange={async (e) => {
                  const next = await window.pulseops.scheduler.set({
                    intervalHours: parseInt(e.target.value, 10)
                  })
                  setScheduler(next)
                }}
              >
                <option value={6}>Setiap 6 jam</option>
                <option value={12}>Setiap 12 jam</option>
                <option value={24}>Setiap 24 jam</option>
              </select>
            </Row>
            <Row label="Terakhir dijalankan">
              <span className="text-[12px] text-text-muted tabular">
                {scheduler.lastRunAt
                  ? new Date(scheduler.lastRunAt).toLocaleString()
                  : 'Belum pernah'}
              </span>
            </Row>
            <Row label="Jalankan sekarang">
              <button
                className="btn"
                disabled={runningSchedule}
                onClick={async () => {
                  setRunningSchedule(true)
                  try {
                    const r = await window.pulseops.scheduler.runNow()
                    alert(
                      r.ok
                        ? `Auto cleanup selesai: ${r.filesCount} file, ${formatBytes(
                            r.bytesFreed
                          )} dibebaskan.`
                        : 'Auto cleanup gagal atau sudah ada yang berjalan.'
                    )
                    const c = await window.pulseops.scheduler.get()
                    setScheduler(c)
                  } finally {
                    setRunningSchedule(false)
                  }
                }}
              >
                <Clock size={14} />
                Run now
              </button>
            </Row>
          </>
        )}
      </Section>

      <Section title="AI Provider (Bring Your Own Key)">
        <div className="text-[12.5px] text-text-muted -mt-1">
          PulseOps sudah punya rekomendasi rule-based gratis. Tambahkan API key di sini hanya kalau
          ingin fitur "Tanya AI" untuk natural-language Q&A. Key disimpan terenkripsi di komputer
          Anda dan dipakai langsung ke provider — tidak melewati server kami.
        </div>

        <Row label="Provider">
          <select
            className="input !w-auto"
            value={aiProvider}
            onChange={(e) => {
              const p = e.target.value as AiProvider
              setAiProvider(p)
              setAiModel(PROVIDER_DEFAULT_MODEL[p])
            }}
          >
            {(Object.keys(PROVIDER_LABELS) as AiProvider[]).map((p) => (
              <option key={p} value={p}>
                {PROVIDER_LABELS[p]}
              </option>
            ))}
          </select>
        </Row>

        <Row label="API Key">
          <div className="flex gap-2 items-center">
            <input
              type={aiKeyVisible ? 'text' : 'password'}
              className="input !w-72"
              placeholder={
                aiStatus?.configured
                  ? '••••••••••••••• (tersimpan)'
                  : 'Tempelkan API key di sini'
              }
              value={aiKey}
              onChange={(e) => setAiKey(e.target.value)}
            />
            <button
              className="btn !py-1.5 !px-2"
              onClick={() => setAiKeyVisible((v) => !v)}
            >
              {aiKeyVisible ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </Row>

        <Row label="Model">
          <input
            type="text"
            className="input !w-72"
            placeholder={PROVIDER_DEFAULT_MODEL[aiProvider]}
            value={aiModel}
            onChange={(e) => setAiModel(e.target.value)}
          />
        </Row>

        {aiProvider === 'custom' && (
          <Row label="Base URL">
            <input
              type="url"
              className="input !w-72"
              placeholder="https://your-llm-host/v1"
              value={aiBaseUrl}
              onChange={(e) => setAiBaseUrl(e.target.value)}
            />
          </Row>
        )}

        <Row label="">
          <div className="flex gap-2 flex-wrap">
            <button
              className="btn btn-primary"
              disabled={aiSaving || (!aiKey && !aiStatus?.configured)}
              onClick={async () => {
                setAiSaving(true)
                try {
                  const patch: any = {
                    provider: aiProvider,
                    model: aiModel || PROVIDER_DEFAULT_MODEL[aiProvider]
                  }
                  if (aiKey) patch.apiKey = aiKey
                  if (aiProvider === 'custom') patch.baseUrl = aiBaseUrl
                  const s = await window.pulseops.ai.setConfig(patch)
                  setAiStatus(s)
                  setAiKey('')
                } finally {
                  setAiSaving(false)
                }
              }}
            >
              {aiSaving ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />}
              Simpan
            </button>
            <button
              className="btn"
              disabled={aiTesting || !aiStatus?.configured}
              onClick={async () => {
                setAiTesting(true)
                setAiTestResult(null)
                try {
                  const r = await window.pulseops.ai.test()
                  setAiTestResult(r)
                } finally {
                  setAiTesting(false)
                }
              }}
            >
              {aiTesting ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              Test koneksi
            </button>
            {aiStatus?.configured && (
              <button
                className="btn btn-danger"
                onClick={async () => {
                  if (!window.confirm('Hapus konfigurasi AI?')) return
                  const s = await window.pulseops.ai.clearConfig()
                  setAiStatus(s)
                }}
              >
                Hapus
              </button>
            )}
          </div>
        </Row>

        {aiTestResult && (
          <div
            className={`text-[12.5px] p-2 rounded border ${
              aiTestResult.ok
                ? 'border-success/40 bg-success/5'
                : 'border-danger/40 bg-danger/10 text-danger'
            }`}
          >
            {aiTestResult.ok
              ? `Berhasil — ${aiTestResult.text?.slice(0, 200)}`
              : `Gagal: ${aiTestResult.error}`}
          </div>
        )}

        {aiStatus?.configured && (
          <div className="text-[11.5px] text-text-muted">
            Status: tersimpan ({aiStatus.provider}
            {aiStatus.model ? ` · ${aiStatus.model}` : ''}){' '}
            {aiStatus.encrypted ? '· terenkripsi' : '· plain (safeStorage tidak tersedia)'}
          </div>
        )}
      </Section>

      <Section title={t('settings.about')}>
        <div className="text-[12.5px] text-text-muted space-y-1">
          <div>PulseOps v{version}</div>
          <div>Modern Windows monitoring & optimizer · Portable</div>
          {fallback && (
            <div className="mt-2 p-2 rounded border border-warning/40 bg-warning/10 text-warning text-[12px]">
              Folder data tidak bisa ditulis di lokasi .exe — fallback ke %APPDATA%\PulseOps.
            </div>
          )}
        </div>
      </Section>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }): JSX.Element {
  return (
    <section className="kpi-card">
      <div className="text-[13px] font-semibold mb-3">{title}</div>
      <div className="space-y-3">{children}</div>
    </section>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }): JSX.Element {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="text-[13px] text-text-muted">{label}</div>
      <div>{children}</div>
    </div>
  )
}

function ThemeBtn({
  active,
  onClick,
  children
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}): JSX.Element {
  return (
    <button
      onClick={onClick}
      className={`btn ${active ? 'btn-primary' : ''}`}
    >
      {children}
    </button>
  )
}

function Toggle({
  checked,
  onChange
}: {
  checked: boolean
  onChange: (v: boolean) => void
}): JSX.Element {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative w-10 h-6 rounded-full transition ${
        checked ? 'bg-accent' : 'bg-surface-alt border border-border'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
          checked ? 'translate-x-4' : ''
        }`}
      />
    </button>
  )
}
