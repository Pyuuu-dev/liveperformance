import { create } from 'zustand'
import type { AppSettings } from '../../electron/types'

interface SettingsState {
  settings: AppSettings | null
  loaded: boolean
  load: () => Promise<void>
  patch: (p: Partial<AppSettings>) => Promise<void>
  applyTheme: (theme: 'dark' | 'light') => void
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: null,
  loaded: false,
  load: async () => {
    const s = await window.pulseops.settings.get()
    set({ settings: s, loaded: true })
    get().applyTheme(s.theme)
  },
  patch: async (p) => {
    const updated = await window.pulseops.settings.set(p)
    set({ settings: updated })
    if (p.theme) get().applyTheme(p.theme)
  },
  applyTheme: (theme) => {
    const root = document.documentElement
    if (theme === 'light') root.classList.add('theme-light')
    else root.classList.remove('theme-light')
  }
}))
