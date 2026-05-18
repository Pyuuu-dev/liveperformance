import { registerMonitorIpc } from './monitor'
import { registerCleanerIpc } from './cleaner'
import { registerSystemIpc } from './system'
import { registerProcessIpc } from './process'
import { registerStartupIpc } from './startup'
import { registerSettingsIpc } from './settings'
import { registerWidgetIpc, registerWindowIpc } from './window'
import { registerOptimizationIpc } from './optimization'

export function registerAllIpc(): void {
  registerMonitorIpc()
  registerCleanerIpc()
  registerSystemIpc()
  registerProcessIpc()
  registerStartupIpc()
  registerSettingsIpc()
  registerWidgetIpc()
  registerWindowIpc()
  registerOptimizationIpc()
}
