import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/globals.css'

interface FastTick {
  cpu: { usage: number; temperature: number | null }
  memory: { percent: number; used: number; total: number }
  gpus: Array<{ utilization: number | null; name: string; temperature: number | null }>
  network: Array<{ rxSec: number; txSec: number }>
}

function Widget(): JSX.Element {
  const [tick, setTick] = useState<FastTick | null>(null)

  useEffect(() => {
    const w = (window as any).pulseopsWidget
    if (!w) return
    void w.start()
    const off = w.onTick((t: any) => {
      if (t?.kind === 'fast') setTick(t.payload as FastTick)
    })
    return () => {
      off?.()
      void w.stop()
    }
  }, [])

  const cpu = tick?.cpu.usage ?? 0
  const ram = tick?.memory.percent ?? 0
  const gpu = tick?.gpus[0]?.utilization ?? 0
  const net = tick?.network.reduce((a, n) => a + n.rxSec + n.txSec, 0) ?? 0

  return (
    <div className="h-screen w-screen bg-black/55 backdrop-blur-md text-white rounded-2xl border border-white/10 overflow-hidden">
      <div className="flex items-center justify-between px-3 pt-2 pb-1 select-none">
        <div className="text-[11px] font-medium tracking-wide opacity-80">PulseOps</div>
        <button
          className="opacity-60 hover:opacity-100 text-[11px]"
          onClick={() => (window as any).pulseopsWidget?.hide()}
        >
          ✕
        </button>
      </div>
      <div className="px-3 pb-3 space-y-1.5">
        <Row label="CPU" value={cpu} color="#4CC2FF" />
        <Row label="RAM" value={ram} color="#2DD4BF" />
        <Row label="GPU" value={gpu ?? 0} color="#F59E0B" />
        <div className="flex items-center justify-between text-[11px] mt-1 opacity-80 tabular">
          <span>Net</span>
          <span>{(net / 1024 / 1024).toFixed(2)} MB/s</span>
        </div>
      </div>
    </div>
  )
}

function Row({ label, value, color }: { label: string; value: number; color: string }): JSX.Element {
  return (
    <div>
      <div className="flex justify-between text-[11px] tabular">
        <span className="opacity-80">{label}</span>
        <span>{value.toFixed(0)}%</span>
      </div>
      <div className="h-1 bg-white/10 rounded overflow-hidden">
        <div
          className="h-full transition-all"
          style={{ width: `${Math.min(100, value)}%`, background: color }}
        />
      </div>
    </div>
  )
}

const root = createRoot(document.getElementById('root') as HTMLElement)
root.render(<Widget />)
