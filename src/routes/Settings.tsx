import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSettingsStore } from '../store/settings'
import { Sun, Moon, Globe, Monitor } from 'lucide-react'

export default function Settings(): JSX.Element {
  const { t, i18n } = useTranslation()
  const settings = useSettingsStore((s) => s.settings)
  const patch = useSettingsStore((s) => s.patch)
  const [version, setVersion] = useState('1.0.0')
  const [fallback, setFallback] = useState(false)

  useEffect(() => {
    ;(window as any).pulseops &&
      Promise.all([
        // @ts-ignore custom invoke
        (window as any).pulseops?.system?.info?.()
      ])
    // version & portable fallback are exposed via separate channels
    ;(window as any).pulseops?.system?.info?.()
    // ipcRenderer-equivalent via preload not directly accessible here; use ipc helpers in window
    // via direct invoke through bridge if present
    const i = (window as any)
    if (i?.pulseops) {
      // use direct ipc by piggyback on info? We expose dedicated channels too.
    }
    fetch('').catch(() => {})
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
