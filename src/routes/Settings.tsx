import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSettingsStore } from '../store/settings'
import { Sun, Moon, Monitor, Bell, Clock } from 'lucide-react'
import { formatBytes } from '../lib/format'
import type { SchedulerConfig } from '../../electron/types'

export default function Settings(): JSX.Element {
  const { t, i18n } = useTranslation()
  const settings = useSettingsStore((s) => s.settings)
  const patch = useSettingsStore((s) => s.patch)
  const [version, setVersion] = useState('1.0.0')
  const [fallback, setFallback] = useState(false)
  const [notifEnabled, setNotifEnabled] = useState(true)
  const [scheduler, setScheduler] = useState<SchedulerConfig | null>(null)
  const [runningSchedule, setRunningSchedule] = useState(false)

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
