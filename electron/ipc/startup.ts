import { ipcMain } from 'electron'
import { listStartup, toggleStartup } from '../services/startup'

export function registerStartupIpc(): void {
  ipcMain.handle('startup:list', async () => {
    return listStartup()
  })
  ipcMain.handle('startup:toggle', async (_, args: { id: string; disabled: boolean }) => {
    return toggleStartup(args.id, args.disabled)
  })
}
