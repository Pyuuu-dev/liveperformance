import React from 'react'
import { Minus, Square, X, Activity } from 'lucide-react'

export function TitleBar(): JSX.Element {
  return (
    <div className="titlebar h-9 flex items-center justify-between px-3 border-b border-border bg-surface/70">
      <div className="flex items-center gap-2 text-[13px] font-medium tracking-wide">
        <Activity size={14} className="text-accent" />
        <span>PulseOps</span>
        <span className="text-text-muted/70 text-[12px]">Monitor & Optimizer</span>
      </div>
      <div className="flex items-center gap-1 no-drag">
        <button
          aria-label="Minimize"
          className="w-9 h-7 grid place-items-center rounded hover:bg-surface-alt transition"
          onClick={() => window.pulseops.system.minimize()}
        >
          <Minus size={14} />
        </button>
        <button
          aria-label="Maximize"
          className="w-9 h-7 grid place-items-center rounded hover:bg-surface-alt transition"
          onClick={() => window.pulseops.system.maximize()}
        >
          <Square size={12} />
        </button>
        <button
          aria-label="Close"
          className="w-9 h-7 grid place-items-center rounded hover:bg-danger hover:text-white transition"
          onClick={() => window.pulseops.system.closeToTray()}
        >
          <X size={14} />
        </button>
      </div>
    </div>
  )
}
