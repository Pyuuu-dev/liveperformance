import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Power, Loader2 } from 'lucide-react'

interface StartupEntry {
  id: string
  scope: 'HKCU' | 'HKLM' | 'StartupFolder'
  name: string
  command: string
  disabled: boolean
}

export default function Startup(): JSX.Element {
  const { t } = useTranslation()
  const [items, setItems] = useState<StartupEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)

  async function load(): Promise<void> {
    setLoading(true)
    try {
      const list = (await window.pulseops.startup.list()) as StartupEntry[]
      setItems(list)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function toggle(id: string, disabled: boolean): Promise<void> {
    setBusy(id)
    const r = await window.pulseops.startup.toggle(id, disabled)
    if (!r.ok) alert(r.error ?? 'Failed')
    await load()
    setBusy(null)
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <header>
        <h1 className="text-2xl font-semibold flex items-center gap-2">
          <Power size={20} className="text-accent" />
          {t('startup.title')}
        </h1>
        <p className="text-text-muted text-sm mt-1">{t('startup.subtitle')}</p>
      </header>

      <div className="kpi-card !p-0 overflow-hidden">
        <table className="w-full text-[13px]">
          <thead className="bg-surface-alt/60 text-text-muted text-left">
            <tr>
              <th className="px-4 py-2.5 w-32">{t('startup.scope')}</th>
              <th className="px-4 py-2.5">{t('startup.name')}</th>
              <th className="px-4 py-2.5">{t('startup.command')}</th>
              <th className="px-4 py-2.5 w-32 text-right">{t('startup.enabled')}</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-text-muted">
                  <Loader2 className="animate-spin inline mr-2" size={14} />
                  {t('common.loading')}
                </td>
              </tr>
            )}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-text-muted">
                  Tidak ada entry startup.
                </td>
              </tr>
            )}
            {!loading &&
              items.map((it) => (
                <tr key={it.id} className="table-row">
                  <td className="px-4 py-2 text-text-muted">{it.scope}</td>
                  <td className="px-4 py-2 font-medium truncate max-w-[260px]">{it.name}</td>
                  <td className="px-4 py-2 text-text-muted truncate max-w-[420px]">
                    {it.command}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <button
                      className={`btn !py-1 !px-2 text-[12px] ${
                        !it.disabled ? 'btn-primary' : ''
                      }`}
                      disabled={busy === it.id}
                      onClick={() => toggle(it.id, !it.disabled)}
                    >
                      {busy === it.id ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : it.disabled ? (
                        'Disabled'
                      ) : (
                        'Enabled'
                      )}
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
