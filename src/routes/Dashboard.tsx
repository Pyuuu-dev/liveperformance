import React from 'react'
import { useMonitorStore } from '../store/monitor'
import { useMonitorStream } from '../hooks/useMonitorStream'
import { KpiCard } from '../components/widgets/KpiCard'
import { Sparkline } from '../components/charts/Sparkline'
import { formatBytes, formatBytesPerSec, formatPercent, formatTemp } from '../lib/format'
import { Cpu, MemoryStick, Gpu, HardDrive, Network, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

export default function Dashboard(): JSX.Element {
  useMonitorStream(['fast', 'slow'])
  const { t } = useTranslation()
  const fast = useMonitorStore((s) => s.fast)
  const slow = useMonitorStore((s) => s.slow)
  const latestFast = useMonitorStore((s) => s.latestFast)
  const latestSlow = useMonitorStore((s) => s.latestSlow)

  const cpuSeries = fast.map((s) => ({ t: s.t, v: s.cpu.usage }))
  const memSeries = fast.map((s) => ({ t: s.t, v: s.memory.percent }))
  const gpuSeries = fast.map((s) => ({
    t: s.t,
    v: s.gpus[0]?.utilization ?? 0
  }))
  const netSeries = fast.map((s) => {
    const total = s.network.reduce((a, n) => a + n.rxSec + n.txSec, 0)
    return { t: s.t, v: total / 1024 / 1024 } // MB/s
  })

  const cpu = latestFast?.cpu
  const memory = latestFast?.memory
  const gpu = latestFast?.gpus?.[0]
  const disk = latestSlow?.diskUsage?.[0]
  const net = latestFast?.network?.reduce(
    (a, n) => ({ rx: a.rx + n.rxSec, tx: a.tx + n.txSec }),
    { rx: 0, tx: 0 }
  )

  return (
    <div className="space-y-5 animate-fade-in">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold leading-tight">{t('dashboard.title')}</h1>
          <p className="text-text-muted text-sm mt-1">{t('app.tagline')}</p>
        </div>
        <Link to="/cleaner?quick=1" className="btn btn-primary">
          <Sparkles size={14} />
          {t('actions.quickClean')}
        </Link>
      </header>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label={t('kpi.cpu')}
          value={formatPercent(cpu?.usage ?? 0, 1)}
          hint={cpu?.temperature != null ? formatTemp(cpu.temperature) : '—'}
          icon={<Cpu size={16} />}
        />
        <KpiCard
          label={t('kpi.ram')}
          value={formatPercent(memory?.percent ?? 0, 1)}
          hint={
            memory ? `${formatBytes(memory.used, 1)} / ${formatBytes(memory.total, 1)}` : '—'
          }
          accent="success"
          icon={<MemoryStick size={16} />}
        />
        <KpiCard
          label={t('kpi.gpu')}
          value={gpu ? formatPercent(gpu.utilization ?? 0, 0) : t('dashboard.noGpu')}
          hint={
            gpu
              ? `${gpu.name} ${gpu.temperature != null ? '· ' + formatTemp(gpu.temperature) : ''}`
              : '—'
          }
          accent="warning"
          icon={<Gpu size={16} />}
        />
        <KpiCard
          label={t('kpi.disk')}
          value={disk ? formatPercent(disk.percent, 1) : '—'}
          hint={
            disk ? `${disk.mount} · ${formatBytes(disk.used, 1)} / ${formatBytes(disk.size, 1)}` : '—'
          }
          accent="danger"
          icon={<HardDrive size={16} />}
        />
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard title={t('kpi.cpu')} unit="%">
          <Sparkline data={cpuSeries} color="#4CC2FF" />
        </ChartCard>
        <ChartCard title={t('kpi.ram')} unit="%">
          <Sparkline data={memSeries} color="#2DD4BF" />
        </ChartCard>
        <ChartCard title={t('kpi.gpu')} unit="%">
          <Sparkline data={gpuSeries} color="#F59E0B" />
        </ChartCard>
        <ChartCard
          title={t('kpi.network')}
          unit="MB/s"
          rightExtra={
            net ? `${formatBytesPerSec(net.rx)} ↓ · ${formatBytesPerSec(net.tx)} ↑` : null
          }
        >
          <Sparkline data={netSeries} color="#A78BFA" yMax={Math.max(1, Math.max(...netSeries.map((s) => s.v), 1))} />
        </ChartCard>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="kpi-card">
          <div className="flex items-center justify-between mb-3">
            <div className="text-[13px] font-semibold">{t('dashboard.topProcesses')}</div>
            <Link to="/processes" className="text-[12px] text-accent hover:underline">
              {t('actions.viewAll')}
            </Link>
          </div>
          <div className="space-y-1.5 max-h-[260px] overflow-auto pr-1">
            {(latestSlow?.processes ?? []).slice(0, 8).map((p) => (
              <div
                key={p.pid}
                className="flex items-center justify-between text-[13px] tabular py-1.5"
              >
                <div className="truncate flex-1 mr-3">
                  <span className="text-text">{p.name}</span>
                  <span className="text-text-muted text-[11px] ml-2">PID {p.pid}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-text-muted">{formatBytes(p.memory)}</span>
                  <span className="w-12 text-right">{formatPercent(p.cpu, 1)}</span>
                </div>
              </div>
            ))}
            {(!latestSlow || latestSlow.processes.length === 0) && (
              <div className="text-text-muted text-[12px]">—</div>
            )}
          </div>
        </div>

        <div className="kpi-card">
          <div className="text-[13px] font-semibold mb-3">{t('dashboard.system')}</div>
          <SystemInfo />
        </div>
      </section>
    </div>
  )
}

function ChartCard({
  title,
  unit,
  rightExtra,
  children
}: {
  title: string
  unit: string
  rightExtra?: React.ReactNode | null
  children: React.ReactNode
}): JSX.Element {
  return (
    <div className="kpi-card">
      <div className="flex items-center justify-between mb-2">
        <div className="text-[13px] font-semibold flex items-baseline gap-2">
          {title}
          <span className="text-[11px] text-text-muted">{unit}</span>
        </div>
        {rightExtra && <div className="text-[11px] text-text-muted tabular">{rightExtra}</div>}
      </div>
      {children}
    </div>
  )
}

function SystemInfo(): JSX.Element {
  const [info, setInfo] = React.useState<any>(null)
  React.useEffect(() => {
    let m = true
    window.pulseops.system.info().then((r) => m && setInfo(r))
    return () => {
      m = false
    }
  }, [])
  if (!info) return <div className="text-text-muted text-sm">—</div>
  return (
    <div className="text-[12.5px] space-y-1.5">
      <Row k="OS" v={`${info.os.distro} ${info.os.release} (${info.os.arch})`} />
      <Row k="Hostname" v={info.os.hostname} />
      <Row k="CPU" v={`${info.cpu.brand} · ${info.cpu.cores}C / ${info.cpu.physicalCores}P`} />
      <Row
        k="GPU"
        v={info.gpus.length === 0 ? 'N/A' : info.gpus.map((g: any) => g.name).join(', ')}
      />
      <Row k="RAM" v={formatBytes(info.totalMemory)} />
    </div>
  )
}

function Row({ k, v }: { k: string; v: string }): JSX.Element {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-text-muted shrink-0">{k}</span>
      <span className="truncate text-right">{v}</span>
    </div>
  )
}
