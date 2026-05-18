import { ipcMain, BrowserWindow, app } from 'electron'
import { showWidget, hideWidget, toggleWidget } from '../services/widget'

export function registerWidgetIpc(): void {
  ipcMain.handle('widget:show', () => showWidget())
  ipcMain.handle('widget:hide', () => hideWidget())
  ipcMain.handle('widget:toggle', () => toggleWidget())
}

export function registerWindowIpc(): void {
  ipcMain.handle('window:minimize', (e) => {
    BrowserWindow.fromWebContents(e.sender)?.minimize()
  })
  ipcMain.handle('window:maximize', (e) => {
    const w = BrowserWindow.fromWebContents(e.sender)
    if (!w) return
    if (w.isMaximized()) w.unmaximize()
    else w.maximize()
  })
  ipcMain.handle('window:close', (e) => {
    BrowserWindow.fromWebContents(e.sender)?.close()
  })
  ipcMain.handle('app:quit', () => {
    app.quit()
  })
}
