import { Tray, Menu, app, BrowserWindow, nativeImage } from 'electron'
import path from 'path'

let tray: Tray | null = null
let lastLevel: 'low' | 'mid' | 'high' = 'low'

interface TrayCallbacks {
  showMain: () => void
  toggleWidget: () => void
  quickClean: () => void
  openSettings: () => void
  quit: () => void
}

function iconPath(level: 'low' | 'mid' | 'high'): string {
  const isDev = !app.isPackaged
  const base = isDev
    ? path.join(process.cwd(), 'resources', 'icons')
    : path.join(process.resourcesPath, 'icons')
  // Try .ico first, fall back to .png so dev works without ico assets
  const ico = path.join(base, `tray-${level}.ico`)
  const png = path.join(base, `tray-${level}.png`)
  return ico
    .replace(/\\/g, '/')
    .toLowerCase()
    .endsWith('.ico')
    ? ico
    : png
}

function buildIcon(level: 'low' | 'mid' | 'high'): Electron.NativeImage {
  const candidates = [
    iconPath(level),
    iconPath(level).replace(/\.ico$/, '.png'),
    path.join(
      app.isPackaged ? process.resourcesPath : path.join(process.cwd(), 'resources'),
      'icons',
      'app.ico'
    )
  ]
  for (const c of candidates) {
    try {
      const img = nativeImage.createFromPath(c)
      if (!img.isEmpty()) return img
    } catch {
      // ignore
    }
  }
  return nativeImage.createEmpty()
}

export function createTray(cbs: TrayCallbacks): Tray {
  tray = new Tray(buildIcon('low'))
  tray.setToolTip('PulseOps')
  rebuildMenu(cbs)
  tray.on('click', () => cbs.showMain())
  return tray
}

export function rebuildMenu(cbs: TrayCallbacks): void {
  if (!tray) return
  const menu = Menu.buildFromTemplate([
    { label: 'Buka PulseOps', click: () => cbs.showMain() },
    { label: 'Tampilkan Widget', click: () => cbs.toggleWidget() },
    { type: 'separator' },
    { label: 'Quick Clean', click: () => cbs.quickClean() },
    { label: 'Pengaturan', click: () => cbs.openSettings() },
    { type: 'separator' },
    { label: 'Keluar', click: () => cbs.quit() }
  ])
  tray.setContextMenu(menu)
}

export function updateTrayStatus(cpuPct: number, memPct: number): void {
  if (!tray) return
  const level: 'low' | 'mid' | 'high' = cpuPct >= 80 ? 'high' : cpuPct >= 50 ? 'mid' : 'low'
  if (level !== lastLevel) {
    lastLevel = level
    try {
      tray.setImage(buildIcon(level))
    } catch {
      // ignore icon errors
    }
  }
  tray.setToolTip(`PulseOps — CPU ${cpuPct.toFixed(0)}% | RAM ${memPct.toFixed(0)}%`)
}

export function destroyTray(): void {
  if (tray) {
    tray.destroy()
    tray = null
  }
}
