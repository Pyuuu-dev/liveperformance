import { ipcMain } from 'electron'

const PROTECTED_NAMES = new Set([
  'system',
  'system idle process',
  'csrss.exe',
  'wininit.exe',
  'services.exe',
  'lsass.exe',
  'smss.exe',
  'winlogon.exe'
])

export function registerProcessIpc(): void {
  ipcMain.handle('process:kill', async (_, pid: number) => {
    if (typeof pid !== 'number' || pid < 100) {
      return { ok: false, error: 'PID terlindungi (system process).' }
    }
    try {
      process.kill(pid, 'SIGTERM')
      // Give it 500ms to exit, else SIGKILL
      setTimeout(() => {
        try {
          process.kill(pid, 'SIGKILL')
        } catch {
          // already gone
        }
      }, 500)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: (err as Error).message }
    }
  })

  ipcMain.handle('process:isProtected', async (_, name: string) => {
    return PROTECTED_NAMES.has((name ?? '').toLowerCase())
  })
}
