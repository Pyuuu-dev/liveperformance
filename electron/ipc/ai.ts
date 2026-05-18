import { ipcMain, BrowserWindow } from 'electron'
import { analyze, explainRule } from '../services/ai/engine'
import { buildSnapshot } from '../services/ai/snapshot'
import * as llm from '../services/ai/llm'
import type { AiProviderConfig } from '../types/ai'

export function registerAiIpc(): void {
  ipcMain.handle('ai:analyze', async () => {
    const snapshot = await buildSnapshot()
    const recs = analyze(snapshot)
    return { snapshot, recommendations: recs }
  })

  ipcMain.handle('ai:explain', async (_, ruleId: string) => {
    return explainRule(ruleId)
  })

  ipcMain.handle('ai:status', async () => llm.getStatus())

  ipcMain.handle('ai:setConfig', async (_, cfg: Partial<AiProviderConfig>) => {
    llm.setConfig(cfg)
    return llm.getStatus()
  })

  ipcMain.handle('ai:clearConfig', async () => {
    llm.clearConfig()
    return llm.getStatus()
  })

  ipcMain.handle('ai:test', async () => llm.testConnection())

  ipcMain.handle('ai:ask', async (_, args: { query: string; includeSnapshot?: boolean }) => {
    const snapshot = args.includeSnapshot !== false ? await buildSnapshot() : null
    return llm.ask(args.query, snapshot)
  })

  // Action dispatcher: receive intent from renderer and route it
  ipcMain.handle(
    'ai:intent',
    async (e, args: { intent: string; payload?: any }) => {
      const win = BrowserWindow.fromWebContents(e.sender)
      switch (args.intent) {
        case 'open-cleaner':
          if (args.payload?.quick) {
            win?.webContents.send('app:navigate', '/cleaner?quick=1')
          } else {
            win?.webContents.send('app:navigate', '/cleaner')
          }
          return { ok: true }
        case 'open-processes':
          win?.webContents.send('app:navigate', '/processes')
          return { ok: true }
        case 'open-startup':
          win?.webContents.send('app:navigate', '/startup')
          return { ok: true }
        case 'open-disk':
          win?.webContents.send('app:navigate', '/disk')
          return { ok: true }
        case 'open-optimize':
          win?.webContents.send('app:navigate', '/optimize')
          return { ok: true }
        default:
          return { ok: false, error: 'unknown-intent' }
      }
    }
  )
}
