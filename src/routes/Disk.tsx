import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { HardDrive, AlertTriangle, CheckCircle2, Loader2, Thermometer, Clock } from 'lucide-react'
import { formatBytes } from '../lib/format'
import type { DiskHealthEntry } from '../../electron/types'

export default function Disk(): JSX.Element {
  const { t } = useTranslation()
  const [available, setAvailable] = useState<boolean | null>(null)
  const [items, setItems] = useState<DiskHealthEntry[]>([])
  const [loading, setLoading] = useState(false)

  async function load(): Promise<void> {
    setLoading(true)
    try {
      const ok = await window.pulseops.disk.smartctlAvailable()
      setAvailable(ok)
      if (ok) {
        const r = await window.pulseops.disk.health()
        setItems(r)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  return (
    <div className="space-y-5 animate-fade-in">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <HardDrive size={20} className="text-accent" /> Disk Health
          </h1>
          <p className="text-text-muted text-sm mt-1">
            SMART status & temperature dari smartctl bundled.
          </p>
        </div>
        <button className="btn" onClick={load} disabled={loading}>
          {loading ? <Loader2 size={14} className="animate-spin" /> : null}
          {t('actions.scan')}
        </button>
      </header>

      {available === false && (
        <div className="kpi-card border-warning/40 bg-warning/5">
          <div className="text-[13px] flex items-start gap-2">
            <AlertTriangle size={16} className="text-warning shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-warning">smartctl belum tersedia</div>
              <div className="text-text-muted mt-1">
                Salin <code className="bg-surface-alt px-1 rounded">smartctl.exe</code> ke folder{' '}
                <code className="bg-surface-alt px-1 rounded">resources/bin/</code> sebelum build.
                Lihat <code>resources/bin/README.md</code>.
              </div>
            </div>
          </div>
        </div>
      )}

      {available && items.length === 0 && !loading && (
        <div className="kpi-card text-text-muted">Tidak ada device terdeteksi.</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {items.map((d) => (
          <DiskCard key={d.device} disk={d} />
        ))}
      </div>
    </div>
  )
}

function DiskCard({ disk }: { disk: DiskHealthEntry }): JSX.Element {
  const statusColor =
    disk.status === 'PASSED'
      ? 'text-success'
      : disk.status === 'FAILED'
      ? 'text-danger'
      : 'text-text-muted'
  const StatusIcon = disk.status === 'PASSED' ? CheckCircle2 : AlertTriangle

  return (
    <div className="kpi-card space-y-3">
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <div className="text-[13px] text-text-muted truncate">{disk.device}</div>
          <div className="text-[15px] font-semibold truncate">{disk.model}</div>
          {disk.serial && (
            <div className="text-[11px] text-text-muted/80 mt-0.5">SN {disk.serial}</div>
          )}
        </div>
        <div className={`flex items-center gap-1.5 ${statusColor}`}>
          <StatusIcon size={16} />
          <span className="text-[12px] font-semibold">{disk.status}</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Metric
          icon={<HardDrive size={12} />}
          label="Kapasitas"
          value={disk.capacityBytes ? formatBytes(disk.capacityBytes) : '—'}
        />
        <Metric
          icon={<Thermometer size={12} />}
          label="Suhu"
          value={disk.temperature != null ? `${disk.temperature}°C` : '—'}
          tone={disk.temperature && disk.temperature >= 60 ? 'warning' : 'default'}
        />
        <Metric
          icon={<Clock size={12} />}
          label="Power-on"
          value={disk.powerOnHours != null ? `${disk.powerOnHours}h` : '—'}
        />
      </div>

      {(disk.reallocatedSectors != null ||
        disk.pendingSectors != null ||
        disk.uncorrectableErrors != null) && (
        <div className="text-[12px] text-text-muted grid grid-cols-3 gap-2 pt-2 border-t border-border">
          <Stat label="Reallocated" v={disk.reallocatedSectors} />
          <Stat label="Pending" v={disk.pendingSectors} />
          <Stat label="Uncorr" v={disk.uncorrectableErrors} />
        </div>
      )}

      {disk.warnings.length > 0 && (
        <div className="space-y-1">
          {disk.warnings.map((w, i) => (
            <div
              key={i}
              className="text-[12px] flex items-center gap-1.5 text-warning bg-warning/10 rounded px-2 py-1"
            >
              <AlertTriangle size={12} />
              {w}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Metric({
  icon,
  label,
  value,
  tone = 'default'
}: {
  icon: React.ReactNode
  label: string
  value: string
  tone?: 'default' | 'warning'
}): JSX.Element {
  return (
    <div>
      <div
        className={`text-[10.5px] uppercase tracking-wider flex items-center gap-1 ${
          tone === 'warning' ? 'text-warning' : 'text-text-muted'
        }`}
      >
        {icon} {label}
      </div>
      <div className={`text-[14px] font-semibold tabular ${tone === 'warning' ? 'text-warning' : ''}`}>
        {value}
      </div>
    </div>
  )
}

function Stat({ label, v }: { label: string; v: number | null }): JSX.Element {
  return (
    <div>
      <div className="opacity-70">{label}</div>
      <div className={`tabular font-medium ${v && v > 0 ? 'text-warning' : 'text-text'}`}>
        {v ?? '—'}
      </div>
    </div>
  )
}
