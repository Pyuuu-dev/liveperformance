import { ipcMain } from 'electron'
import { settings } from '../services/db'
import type { AppSettings } from '../types'

const KEY = 'app'
const DEFAULTS: AppSettings = {
  theme: 'dark',
  locale: 'id',
  startMinimized: false,
  closeToTray: true,
  widget: {
    visible: false,
    x: null,
    y: null,
    locked: false
  }
}

export function getAppSettings(): AppSettings {
  const stored = settings.get<Partial<AppSettings>>(KEY, {})
  return { ...DEFAULTS, ...stored, widget: { ...DEFAULTS.widget, ...(stored.widget ?? {}) } }
}

export function setAppSettings(patch: Partial<AppSettings>): AppSettings {
  const merged = { ...getAppSettings(), ...patch }
  settings.set(KEY, merged)
  return merged
}

export function registerSettingsIpc(): void {
  ipcMain.handle('settings:get', async () => getAppSettings())
  ipcMain.handle('settings:set', async (_, patch: Partial<AppSettings>) => setAppSettings(patch))
}
