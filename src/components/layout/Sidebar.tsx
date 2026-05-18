import React from 'react'
import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  Cpu,
  Sparkles,
  Power,
  Settings as SettingsIcon,
  Zap,
  HardDrive,
  Gamepad2,
  Wand2
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface NavItem {
  to: string
  icon: typeof LayoutDashboard
  key: string
}

const items: NavItem[] = [
  { to: '/dashboard', icon: LayoutDashboard, key: 'nav.dashboard' },
  { to: '/recommendations', icon: Wand2, key: 'nav.recommendations' },
  { to: '/processes', icon: Cpu, key: 'nav.processes' },
  { to: '/cleaner', icon: Sparkles, key: 'nav.cleaner' },
  { to: '/optimize', icon: Gamepad2, key: 'nav.optimize' },
  { to: '/disk', icon: HardDrive, key: 'nav.disk' },
  { to: '/startup', icon: Power, key: 'nav.startup' },
  { to: '/settings', icon: SettingsIcon, key: 'nav.settings' }
]

export function Sidebar(): JSX.Element {
  const { t } = useTranslation()

  return (
    <aside className="w-[220px] shrink-0 border-r border-border bg-surface/60 flex flex-col py-4">
      <div className="px-4 mb-4 flex items-center gap-2">
        <div className="w-8 h-8 grid place-items-center rounded-lg bg-accent/15 text-accent">
          <Zap size={16} />
        </div>
        <div>
          <div className="text-[13px] font-semibold leading-none">PulseOps</div>
          <div className="text-[11px] text-text-muted mt-1">Realtime monitor</div>
        </div>
      </div>
      <nav className="flex-1 px-2 space-y-1">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              [
                'flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium transition',
                isActive
                  ? 'bg-accent/15 text-accent border border-accent/30'
                  : 'text-text-muted hover:bg-surface-alt hover:text-text border border-transparent'
              ].join(' ')
            }
          >
            <item.icon size={16} />
            <span>{t(item.key)}</span>
          </NavLink>
        ))}
      </nav>

      <div className="px-4 pt-2 text-[11px] text-text-muted/70 border-t border-border/60 mt-2">
        <div>v1.0.0 · Portable</div>
      </div>
    </aside>
  )
}
