import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Gamepad2,
  Zap,
  Power,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Trash2
} from 'lucide-react'
import { formatBytes } from '../lib/format'
import type { GamingModeStatus } from '../../electron/types'

export default function Optimize(): JSX.Element {
  const { t } = useTranslation()
  const [gaming, setGaming] = useState<GamingModeStatus | null>(null)
  const [busyGaming, setBusyGaming] = useState(false)
  const [busyRam, setBusyRam] = useState(false)
  const [lastResult, setLastResult] = useState<string | null>(null)

  async function refresh(): Promise<void> {
    const s = await window.pulseops.gaming.status()
    setGaming(s)
  }

  useEffect(() => {
    void refresh()
  }, [])

  async function toggleGaming(): Promise<void> {
    setBusyGaming(true)
    try {
      if (gaming?.enabled) {
        const r = await window.pulseops.gaming.disable()
        setLastResult(r.restored ? 'Gaming Mode dinonaktifkan, power plan dipulihkan.' : 'Gaming Mode dinonaktifkan.')
      } else {
        const r = await window.pulseops.gaming.enable()
        setLastResult(
          `Gaming Mode aktif. ${r.loweredCount} proses background diturunkan prioritasnya${
            r.planChanged ? ', power plan diubah ke High Performance' : ''
          }.`
        )
      }
      await refresh()
    } finally {
      setBusyGaming(false)
    }
  }

  async function trimRam(): Promise<void> {
    setBusyRam(true)
    try {
      const r = await window.pulseops.ram.trim()
      if (r.ok) {
        setLastResult(
          r.freedBytes > 0
            ? `RAM optimizer berhasil — ${formatBytes(r.freedBytes)} dibebaskan.`
            : 'RAM optimizer dijalankan. Sistem sudah optimal, tidak ada working set yang signifikan untuk di-trim.'
        )
      } else {
        setLastResult(`Gagal: ${r.error ?? 'unknown error'}`)
      }
    } finally {
      setBusyRam(false)
    }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <header>
        <h1 className="text-2xl font-semibold flex items-center gap-2">
          <Zap size={20} className="text-accent" /> Optimasi
        </h1>
        <p className="text-text-muted text-sm mt-1">
          Gaming Mode, RAM optimizer, dan tindakan optimasi cepat.
        </p>
      </header>

      {lastResult && (
        <div className="kpi-card border-accent/40 text-[13px] flex items-start gap-2">
          <CheckCircle2 size={16} className="text-success shrink-0 mt-0.5" />
          <div className="flex-1">{lastResult}</div>
          <button className="text-text-muted hover:text-text" onClick={() => setLastResult(null)}>
            ✕
          </button>
        </div>
      )}

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card
          icon={<Gamepad2 size={18} />}
          title="Gaming Mode"
          description="Turunkan prioritas browser/sync apps, switch ke High Performance power plan, dan kurangi background noise."
          accent={gaming?.enabled ? 'success' : 'default'}
        >
          <div className="flex items-center justify-between">
            <div className="text-[12.5px] text-text-muted">
              Status:{' '}
              <span
                className={
                  gaming?.enabled ? 'text-success font-semibold' : 'text-text-muted'
                }
              >
                {gaming?.enabled ? 'AKTIF' : 'Nonaktif'}
              </span>
              {gaming?.enabled && gaming.startedAt && (
                <div className="text-[11px] text-text-muted/70 mt-0.5">
                  Sejak {new Date(gaming.startedAt).toLocaleTimeString()} ·{' '}
                  {gaming.loweredCount} proses
                </div>
              )}
            </div>
            <button
              className={`btn ${gaming?.enabled ? 'btn-danger' : 'btn-primary'}`}
              onClick={toggleGaming}
              disabled={busyGaming}
            >
              {busyGaming ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Power size={14} />
              )}
              {gaming?.enabled ? 'Matikan' : 'Aktifkan'}
            </button>
          </div>
        </Card>

        <Card
          icon={<Trash2 size={18} />}
          title="RAM Optimizer"
          description="Trim working set semua proses (mirip dengan SetProcessWorkingSetSize). Aman, reversible — Windows akan re-fault halaman saat dibutuhkan."
        >
          <div className="flex items-center justify-between">
            <div className="text-[12.5px] text-text-muted">
              Bebaskan halaman RAM yang tidak terpakai aktif.
            </div>
            <button className="btn btn-primary" onClick={trimRam} disabled={busyRam}>
              {busyRam ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
              Trim
            </button>
          </div>
        </Card>
      </section>

      <div className="kpi-card border-warning/30 text-[12px] text-text-muted flex items-start gap-2">
        <AlertCircle size={14} className="text-warning shrink-0 mt-0.5" />
        <div>
          Gaming Mode dan RAM Optimizer butuh hak admin untuk menjangkau proses sistem. UAC akan
          muncul saat dibutuhkan. Jika gagal di proses tertentu, langkah lain tetap berjalan.
        </div>
      </div>
    </div>
  )
}

function Card({
  icon,
  title,
  description,
  accent = 'default',
  children
}: {
  icon: React.ReactNode
  title: string
  description: string
  accent?: 'default' | 'success'
  children: React.ReactNode
}): JSX.Element {
  return (
    <div
      className={`kpi-card space-y-3 ${
        accent === 'success' ? 'border-success/40 bg-success/5' : ''
      }`}
    >
      <div className="flex items-center gap-2">
        <span
          className={`w-8 h-8 rounded-lg grid place-items-center ${
            accent === 'success'
              ? 'bg-success/15 text-success'
              : 'bg-accent/15 text-accent'
          }`}
        >
          {icon}
        </span>
        <div className="text-[14px] font-semibold">{title}</div>
      </div>
      <div className="text-[12.5px] text-text-muted">{description}</div>
      {children}
    </div>
  )
}
