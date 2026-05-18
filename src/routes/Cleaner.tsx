import React, { useEffect, useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { Sparkles, Trash2, AlertCircle, CheckCircle2, Loader2, History } from 'lucide-react'
import type { CleanerCategory, CleanerCategoryId, ScanReport, CleanMode } from '../../electron/types'
import { formatBytes } from '../lib/format'

export default function Cleaner(): JSX.Element {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const quick = params.get('quick') === '1'

  const [categories, setCategories] = useState<CleanerCategory[]>([])
  const [enabled, setEnabled] = useState<Record<string, boolean>>({})
  const [report, setReport] = useState<ScanReport | null>(null)
  const [scanning, setScanning] = useState(false)
  const [executing, setExecuting] = useState(false)
  const [progress, setProgress] = useState<{ pct: number; message?: string } | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [mode, setMode] = useState<CleanMode>('recycle')
  const [history, setHistory] = useState<any[]>([])
  const [showHistory, setShowHistory] = useState(false)

  useEffect(() => {
    let m = true
    window.pulseops.cleaner.listCategories().then((c) => {
      if (!m) return
      setCategories(c)
      const init: Record<string, boolean> = {}
      for (const cat of c) init[cat.id] = cat.defaultEnabled
      setEnabled(init)
    })
    const off = window.pulseops.cleaner.onProgress((p) => setProgress(p))
    return () => {
      m = false
      off()
    }
  }, [])

  useEffect(() => {
    if (quick && categories.length > 0 && !report && !scanning) {
      void doScan()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quick, categories])

  async function doScan(): Promise<void> {
    setScanning(true)
    setReport(null)
    setSelected(new Set())
    const ids = Object.entries(enabled)
      .filter(([, v]) => v)
      .map(([k]) => k as CleanerCategoryId)
    try {
      const r = await window.pulseops.cleaner.scan(ids)
      setReport(r)
      setSelected(new Set(r.items.filter((i) => !i.protected).map((i) => i.id)))
    } finally {
      setScanning(false)
    }
  }

  async function doExecute(): Promise<void> {
    if (!report) return
    const totalBytes = report.items
      .filter((i) => selected.has(i.id))
      .reduce((a, i) => a + i.size, 0)
    const ok = window.confirm(
      t('cleaner.confirmBody', {
        count: selected.size,
        size: formatBytes(totalBytes),
        mode: mode === 'recycle' ? t('cleaner.modeRecycle') : t('cleaner.modePermanent')
      })
    )
    if (!ok) return
    setExecuting(true)
    setProgress({ pct: 0 })
    try {
      const r = await window.pulseops.cleaner.execute(Array.from(selected), mode)
      alert(`${t('common.success')}: ${formatBytes(r.totalBytes)}`)
      setReport(null)
      setSelected(new Set())
    } finally {
      setExecuting(false)
      setProgress(null)
    }
  }

  async function loadHistory(): Promise<void> {
    const h = await window.pulseops.cleaner.history()
    setHistory(h)
    setShowHistory(true)
  }

  const totalSelectedBytes = useMemo(() => {
    if (!report) return 0
    return report.items.filter((i) => selected.has(i.id)).reduce((a, i) => a + i.size, 0)
  }, [report, selected])

  return (
    <div className="space-y-5 animate-fade-in">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t('cleaner.title')}</h1>
          <p className="text-text-muted text-sm mt-1">{t('cleaner.subtitle')}</p>
        </div>
        <div className="flex gap-2">
          <button className="btn" onClick={loadHistory}>
            <History size={14} />
            {t('cleaner.history')}
          </button>
          <button
            className="btn btn-primary"
            onClick={doScan}
            disabled={scanning || executing}
          >
            {scanning ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {scanning ? t('cleaner.scanInProgress') : t('actions.scan')}
          </button>
        </div>
      </header>

      <section className="kpi-card">
        <div className="text-[13px] font-semibold mb-3">Kategori</div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {categories.map((c) => (
            <label
              key={c.id}
              className="flex items-start gap-3 p-3 rounded-lg border border-border bg-surface-alt/50 hover:border-accent/40 cursor-pointer transition"
            >
              <input
                type="checkbox"
                className="mt-0.5"
                checked={enabled[c.id] ?? false}
                onChange={(e) =>
                  setEnabled((s) => ({ ...s, [c.id]: e.target.checked }))
                }
              />
              <div className="flex-1">
                <div className="text-[13px] font-medium flex items-center gap-2">
                  {c.name}
                  {c.requiresAdmin && (
                    <span className="text-[10px] uppercase tracking-wider text-warning bg-warning/10 px-1.5 py-0.5 rounded">
                      Admin
                    </span>
                  )}
                </div>
                <div className="text-[12px] text-text-muted mt-0.5">{c.description}</div>
              </div>
            </label>
          ))}
        </div>
      </section>

      {report && (
        <section className="kpi-card !p-0 overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-border">
            <div>
              <div className="text-[13px] font-semibold">
                {t('cleaner.totalFound')}: {report.totalCount} item ·{' '}
                {formatBytes(report.totalBytes)}
              </div>
              <div className="text-[12px] text-text-muted">
                {t('cleaner.totalSelected')}: {selected.size} · {formatBytes(totalSelectedBytes)}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <select
                className="input !w-auto"
                value={mode}
                onChange={(e) => setMode(e.target.value as CleanMode)}
                disabled={executing}
              >
                <option value="recycle">{t('cleaner.modeRecycle')}</option>
                <option value="permanent">{t('cleaner.modePermanent')}</option>
              </select>
              <button
                className="btn btn-danger"
                disabled={selected.size === 0 || executing}
                onClick={doExecute}
              >
                {executing ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Trash2 size={14} />
                )}
                {t('actions.clean')}
              </button>
            </div>
          </div>

          {progress && executing && (
            <div className="px-4 py-2 border-b border-border bg-surface-alt/40">
              <div className="text-[12px] text-text-muted truncate mb-1">
                {progress.message ?? '…'}
              </div>
              <div className="h-1 bg-surface rounded overflow-hidden">
                <div
                  className="h-full bg-accent transition-all"
                  style={{ width: `${progress.pct}%` }}
                />
              </div>
            </div>
          )}

          <div className="max-h-[420px] overflow-auto">
            {report.items.length === 0 && (
              <div className="p-8 text-center text-text-muted">
                <CheckCircle2 className="mx-auto mb-2" />
                {t('cleaner.noResults')}
              </div>
            )}
            {report.items.slice(0, 200).map((it) => (
              <label
                key={it.id}
                className={`flex items-center gap-3 px-4 py-2 border-b border-border/60 text-[12.5px] hover:bg-surface-alt/40 ${
                  it.protected ? 'opacity-50' : ''
                }`}
              >
                <input
                  type="checkbox"
                  disabled={it.protected}
                  checked={selected.has(it.id)}
                  onChange={(e) => {
                    setSelected((s) => {
                      const next = new Set(s)
                      if (e.target.checked) next.add(it.id)
                      else next.delete(it.id)
                      return next
                    })
                  }}
                />
                <div className="flex-1 truncate">
                  <span className="text-[11px] uppercase text-text-muted mr-2">
                    {it.category}
                  </span>
                  <span className="tabular">{it.path}</span>
                  {it.protected && (
                    <span className="ml-2 text-warning text-[11px] inline-flex items-center gap-1">
                      <AlertCircle size={11} /> protected
                    </span>
                  )}
                </div>
                <div className="tabular text-text-muted shrink-0">{formatBytes(it.size)}</div>
              </label>
            ))}
            {report.items.length > 200 && (
              <div className="p-3 text-center text-[12px] text-text-muted">
                + {report.items.length - 200} item lainnya disertakan tapi tidak ditampilkan
              </div>
            )}
          </div>
        </section>
      )}

      {showHistory && (
        <section className="kpi-card">
          <div className="flex items-center justify-between mb-3">
            <div className="text-[13px] font-semibold">{t('cleaner.history')}</div>
            <button className="btn !py-1 text-[12px]" onClick={() => setShowHistory(false)}>
              Tutup
            </button>
          </div>
          {history.length === 0 ? (
            <div className="text-text-muted text-[12px]">—</div>
          ) : (
            <div className="space-y-1.5 text-[12.5px]">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between border-b border-border/50 py-1.5"
                >
                  <div>
                    <span className="font-medium">{h.category}</span>
                    <span className="text-text-muted ml-2">
                      {new Date(h.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <div className="tabular text-text-muted">
                    {h.filesCount} files · {formatBytes(h.bytesFreed)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
