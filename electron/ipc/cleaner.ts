import { ipcMain } from 'electron'
import { listCategories, scan, execute, runAction } from '../services/cleaner'
import { cleanupHistory } from '../services/db'
import type { CleanerCategoryId, CleanMode, ScanItem } from '../types'

let lastReportItems: ScanItem[] = []

export function registerCleanerIpc(): void {
  ipcMain.handle('cleaner:list', async () => {
    return listCategories()
  })

  ipcMain.handle('cleaner:scan', async (_, categories: CleanerCategoryId[]) => {
    const r = await scan(categories)
    lastReportItems = r.items
    return r
  })

  ipcMain.handle(
    'cleaner:execute',
    async (e, args: { itemIds: string[]; mode: CleanMode }) => {
      const onProgress = (p: { phase: string; pct: number; message?: string }) => {
        e.sender.send('cleaner:progress', p)
      }
      const result = await execute(lastReportItems, args.itemIds, args.mode, onProgress)
      return result
    }
  )

  ipcMain.handle('cleaner:action', async (_, category: CleanerCategoryId) => {
    return runAction(category)
  })

  ipcMain.handle('cleaner:history', async () => {
    return cleanupHistory.list(50)
  })
}
