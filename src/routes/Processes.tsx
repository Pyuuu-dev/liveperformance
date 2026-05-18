import React, { useMemo, useState } from 'react'
import { useMonitorStore } from '../store/monitor'
import { useMonitorStream } from '../hooks/useMonitorStream'
import { formatBytes, formatPercent } from '../lib/format'
import { useTranslation } from 'react-i18next'
import { Search, X } from 'lucide-react'

export default function Processes(): JSX.Element {
  useMonitorStream(['slow'])
  const { t } = useTranslation()
  const latestSlow = useMonitorStore((s) => s.latestSlow)
  const [filter, setFilter] = useState('')
  const [sort, setSort] = useState<'cpu' | 'memory' | 'name'>('cpu')

  const rows = useMemo(() => {
    const list = latestSlow?.processes ?? []
    const f = filter.toLowerCase()
    const filtered = f ? list.filter((p) => p.name.toLowerCase().includes(f)) : list
    const sorted = [...filtered].sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name)
      if (sort === 'memory') return b.memory - a.memory
      return b.cpu - a.cpu
    })
    return sorted
  }, [latestSlow, filter, sort])

  async function killProcess(pid: number, name: string): Promise<void> {
    const ok = window.confirm(
      t('processes.killConfirmBody', { name, pid }) + '\n\n' + t('actions.confirm') + '?'
    )
    if (!ok) return
    const r = await window.pulseops.process.kill(pid)
    if (!r.ok) alert(r.error ?? 'Failed')
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{t('processes.title')}</h1>
        <div className="relative max-w-sm w-full">
          <Search size={14} className="absolute left-3 top-2.5 text-text-muted" />
          <input
            className="input pl-8 pr-8"
            placeholder="Cari proses..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          {filter && (
            <button
              className="absolute right-2 top-2 text-text-muted hover:text-text"
              onClick={() => setFilter('')}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </header>

      <div className="kpi-card !p-0 overflow-hidden">
        <table className="w-full text-[13px]">
          <thead className="bg-surface-alt/60 text-text-muted text-left">
            <tr>
              <Th onClick={() => setSort('name')} active={sort === 'name'}>
                {t('processes.name')}
              </Th>
              <th className="px-4 py-2.5 w-24 tabular">PID</th>
              <Th onClick={() => setSort('cpu')} active={sort === 'cpu'}>
                {t('processes.cpu')}
              </Th>
              <Th onClick={() => setSort('memory')} active={sort === 'memory'}>
                {t('processes.memory')}
              </Th>
              <th className="px-4 py-2.5 w-32"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.pid} className="table-row">
                <td className="px-4 py-2 truncate max-w-[260px]">{p.name}</td>
                <td className="px-4 py-2 tabular text-text-muted">{p.pid}</td>
                <td className="px-4 py-2 tabular">
                  <Bar value={p.cpu} max={100} color="bg-accent" />
                  <span className="ml-2 inline-block w-14 text-right">
                    {formatPercent(p.cpu, 1)}
                  </span>
                </td>
                <td className="px-4 py-2 tabular text-text-muted">{formatBytes(p.memory)}</td>
                <td className="px-4 py-2 text-right">
                  <button
                    className="btn btn-danger !py-1 !px-2 text-[12px]"
                    onClick={() => killProcess(p.pid, p.name)}
                  >
                    {t('actions.kill')}
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-text-muted">
                  {t('common.loading')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Th({
  onClick,
  active,
  children
}: {
  onClick: () => void
  active: boolean
  children: React.ReactNode
}): JSX.Element {
  return (
    <th
      onClick={onClick}
      className={`px-4 py-2.5 cursor-pointer hover:text-text ${active ? 'text-accent' : ''}`}
    >
      {children}
    </th>
  )
}

function Bar({ value, max, color }: { value: number; max: number; color: string }): JSX.Element {
  const pct = Math.min(100, Math.max(0, (value / max) * 100))
  return (
    <span className="inline-block w-24 h-1.5 rounded bg-surface-alt overflow-hidden align-middle">
      <span className={`block h-full ${color}`} style={{ width: `${pct}%` }} />
    </span>
  )
}
