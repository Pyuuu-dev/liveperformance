import { app, BrowserWindow, Menu, nativeTheme, shell } from 'electron'
import path from 'path'
import { logger } from './services/logger'
import { getDataDir, isPortableFallback } from './services/paths'
import { getDb, closeDb } from './services/db'
import { registerAllIpc } from './ipc'
import { startMonitor, stopMonitor } from './ipc/monitor'
import { createTray, destroyTray, updateTrayStatus, rebuildMenu } from './services/tray'
import { createWidget, hideWidget, toggleWidget } from './services/widget'
import { getAppSettings } from './ipc/settings'

let mainWindow: BrowserWindow | null = null
let isQuitting = false

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 960,
    minHeight: 600,
    frame: false,
    backgroundColor: '#0F1115',
    show: false,
    titleBarStyle: 'hidden',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  Menu.setApplicationMenu(null)

  // Apply Mica/Acrylic on Windows 11 (best effort)
  if (process.platform === 'win32') {
    try {
      // @ts-ignore - vibrancy is supported on Windows in newer Electron
      win.setBackgroundMaterial?.('mica')
    } catch {
      // ignore
    }
  }

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    win.loadURL(devUrl)
    win.webContents.openDevTools({ mode: 'detach' })
  } else {
    win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'))
  }

  win.once('ready-to-show', () => {
    win.show()
  })

  win.on('close', (e) => {
    const settings = getAppSettings()
    if (settings.closeToTray && !isQuitting) {
      e.preventDefault()
      win.hide()
    }
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  return win
}

function setupTray(): void {
  createTray({
    showMain: () => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        mainWindow = createMainWindow()
      } else {
        mainWindow.show()
        mainWindow.focus()
      }
    },
    toggleWidget: () => toggleWidget(),
    quickClean: () => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        mainWindow = createMainWindow()
      } else {
        mainWindow.show()
      }
      mainWindow.webContents.send('app:navigate', '/cleaner?quick=1')
    },
    openSettings: () => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        mainWindow = createMainWindow()
      } else {
        mainWindow.show()
      }
      mainWindow.webContents.send('app:navigate', '/settings')
    },
    quit: () => {
      isQuitting = true
      app.quit()
    }
  })
  rebuildMenu({
    showMain: () => mainWindow?.show(),
    toggleWidget: () => toggleWidget(),
    quickClean: () => mainWindow?.webContents.send('app:navigate', '/cleaner?quick=1'),
    openSettings: () => mainWindow?.webContents.send('app:navigate', '/settings'),
    quit: () => {
      isQuitting = true
      app.quit()
    }
  })
}

function trayUpdateLoop(): void {
  // Listen for fast ticks via main relay to update tray text
  const { ipcMain } = require('electron') as typeof import('electron')
  ipcMain.on('__tray_tick__', () => {
    // not used; tray updates piggyback on broadcast hook below
  })
}

// Single instance
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
}

app.on('second-instance', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  }
})

app.whenReady().then(() => {
  logger().info({ dataDir: getDataDir(), fallback: isPortableFallback() }, 'app starting')
  // Initialize DB (run migrations)
  try {
    getDb()
  } catch (err) {
    logger().error({ err }, 'failed to initialize database')
  }

  registerAllIpc()
  trayUpdateLoop()

  mainWindow = createMainWindow()
  setupTray()

  // Restore widget if previously visible
  const settings = getAppSettings()
  if (settings.widget.visible) {
    createWidget()
    setTimeout(() => {
      const w = require('./services/widget') as typeof import('./services/widget')
      w.showWidget()
    }, 800)
  }

  // Hook tray status updates by listening to ipc events from main relay
  const { ipcMain } = require('electron') as typeof import('electron')
  ipcMain.on('monitor:internal:fast', (_e, payload: any) => {
    try {
      updateTrayStatus(payload?.cpu?.usage ?? 0, payload?.memory?.percent ?? 0)
    } catch {
      // ignore
    }
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow()
    }
  })
})

app.on('before-quit', () => {
  isQuitting = true
})

app.on('window-all-closed', () => {
  // Keep tray running even when all windows are closed (closeToTray behavior).
  // Only quit if explicitly requested.
  if (isQuitting) {
    if (process.platform !== 'darwin') app.quit()
  }
})

app.on('quit', () => {
  try {
    stopMonitor()
  } catch {
    // ignore
  }
  destroyTray()
  closeDb()
})

// Start monitor lazily once any renderer subscribes (handled in registerMonitorIpc).
// But pre-warm the worker so first dashboard load is responsive.
app.whenReady().then(() => {
  setTimeout(() => startMonitor(), 1000)
})
