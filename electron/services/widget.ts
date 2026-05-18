import { BrowserWindow, screen, app } from 'electron'
import path from 'path'
import { settings } from './db'

let widget: BrowserWindow | null = null

interface WidgetState {
  x: number | null
  y: number | null
  visible: boolean
  locked: boolean
}

function loadState(): WidgetState {
  return settings.get<WidgetState>('widget', {
    x: null,
    y: null,
    visible: false,
    locked: false
  })
}

function saveState(patch: Partial<WidgetState>): void {
  const cur = loadState()
  settings.set('widget', { ...cur, ...patch })
}

export function createWidget(): BrowserWindow {
  if (widget && !widget.isDestroyed()) return widget

  const state = loadState()
  const display = screen.getPrimaryDisplay()
  const width = 220
  const height = 130
  const x = state.x ?? display.workArea.x + display.workArea.width - width - 24
  const y = state.y ?? display.workArea.y + display.workArea.height - height - 60

  widget = new BrowserWindow({
    width,
    height,
    x,
    y,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    movable: !state.locked,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'widget-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  widget.setAlwaysOnTop(true, 'screen-saver')
  widget.setVisibleOnAllWorkspaces(true)

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    widget.loadURL(`${devUrl}/widget.html`)
  } else {
    widget.loadFile(path.join(__dirname, '..', 'renderer', 'widget.html'))
  }

  widget.on('moved', () => {
    if (!widget) return
    const [wx, wy] = widget.getPosition()
    saveState({ x: wx, y: wy })
  })

  widget.on('closed', () => {
    widget = null
  })

  return widget
}

export function showWidget(): void {
  const w = createWidget()
  w.showInactive()
  saveState({ visible: true })
}

export function hideWidget(): void {
  if (widget && !widget.isDestroyed()) {
    widget.hide()
  }
  saveState({ visible: false })
}

export function toggleWidget(): void {
  const state = loadState()
  if (state.visible && widget && !widget.isDestroyed()) {
    hideWidget()
  } else {
    showWidget()
  }
}

export function isWidgetVisible(): boolean {
  return widget !== null && !widget.isDestroyed() && widget.isVisible()
}

export function getWidgetWindow(): BrowserWindow | null {
  return widget
}
