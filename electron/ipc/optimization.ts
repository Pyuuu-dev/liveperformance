import { ipcMain } from 'electron'
import {
  enableGamingMode,
  disableGamingMode,
  getGamingModeStatus,
  trimWorkingSets
} from '../services/gaming'
import { readAllDisksHealth, isSmartctlAvailable } from '../services/disk-health'
import { setEnabled as setNotifEnabled, isEnabled as isNotifEnabled } from '../services/notifications'
import * as scheduler from '../services/scheduler'

export function registerOptimizationIpc(): void {
  ipcMain.handle('gaming:enable', async () => enableGamingMode())
  ipcMain.handle('gaming:disable', async () => disableGamingMode())
  ipcMain.handle('gaming:status', async () => getGamingModeStatus())
  ipcMain.handle('ram:trim', async () => trimWorkingSets())

  ipcMain.handle('disk:health', async () => readAllDisksHealth())
  ipcMain.handle('disk:smartctlAvailable', async () => isSmartctlAvailable())

  ipcMain.handle('notifications:setEnabled', async (_, b: boolean) => {
    setNotifEnabled(b)
    return { ok: true }
  })
  ipcMain.handle('notifications:isEnabled', async () => isNotifEnabled())

  ipcMain.handle('scheduler:get', async () => scheduler.getConfig())
  ipcMain.handle('scheduler:set', async (_, patch: any) => scheduler.setConfig(patch))
  ipcMain.handle('scheduler:runNow', async () => scheduler.runOnce())
}
