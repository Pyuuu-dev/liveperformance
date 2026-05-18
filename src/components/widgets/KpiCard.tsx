import React from 'react'

interface KpiProps {
  label: string
  value: string
  hint?: string
  accent?: 'accent' | 'success' | 'warning' | 'danger'
  icon?: React.ReactNode
}

export function KpiCard({ label, value, hint, accent = 'accent', icon }: KpiProps): JSX.Element {
  const accentClass =
    accent === 'success'
      ? 'text-success'
      : accent === 'warning'
      ? 'text-warning'
      : accent === 'danger'
      ? 'text-danger'
      : 'text-accent'

  return (
    <div className="kpi-card animate-fade-in">
      <div className="flex items-center justify-between mb-1">
        <div className="text-[12px] text-text-muted uppercase tracking-wider font-medium">
          {label}
        </div>
        {icon && <div className={accentClass}>{icon}</div>}
      </div>
      <div className="text-[28px] font-semibold tabular leading-tight">{value}</div>
      {hint && <div className="text-[12px] text-text-muted mt-1 tabular">{hint}</div>}
    </div>
  )
}
