import { exec } from 'child_process'
import { promisify } from 'util'
import { logger } from './logger'
import { runElevated } from './elevation'

const execAsync = promisify(exec)

/**
 * Gaming Mode: temporarily lowers priority of known "background noise" processes
 * (browsers, syncing apps, search indexer) and switches Windows power plan to High Performance.
 *
 * Strategy:
 *  - Use `wmic process where name="..." CALL setpriority` for priority adjustment
 *    (deprecated but still ships on Win10; falls back to PowerShell).
 *  - Persist the previous power plan GUID so we can restore on disable.
 *  - Pause Windows Search indexing service (best-effort, requires admin).
 *
 * NOTE: This is a coarse-grained tool. Users with bespoke workflows can disable
 * specific entries via Settings (Phase 3).
 */

interface GamingModeState {
  enabled: boolean
  previousPlanGuid: string | null
  loweredPids: number[]
  startedAt: number | null
}

const state: GamingModeState = {
  enabled: false,
  previousPlanGuid: null,
  loweredPids: [],
  startedAt: null
}

// Windows GUIDs for built-in power plans (stable across Win10/11)
const HIGH_PERFORMANCE_GUID = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c'

const NOISY_PROCESS_NAMES = [
  'OneDrive.exe',
  'Dropbox.exe',
  'GoogleDriveFS.exe',
  'Slack.exe',
  'Teams.exe',
  'Skype.exe',
  'Discord.exe',
  'Spotify.exe',
  'SearchProtocolHost.exe',
  'SearchFilterHost.exe',
  'CompatTelRunner.exe'
]

async function getActivePlanGuid(): Promise<string | null> {
  try {
    const { stdout } = await execAsync('powercfg /getactivescheme', { windowsHide: true } as any)
    const m = stdout.match(/([0-9a-fA-F-]{36})/)
    return m ? m[1] : null
  } catch {
    return null
  }
}

async function setActivePlan(guid: string): Promise<boolean> {
  try {
    await execAsync(`powercfg /setactive ${guid}`, { windowsHide: true } as any)
    return true
  } catch (err) {
    logger().warn({ err: (err as Error).message, guid }, 'failed to set power plan')
    return false
  }
}

async function lowerProcessPriority(name: string): Promise<number[]> {
  const lowered: number[] = []
  // Try PowerShell first (more reliable on modern Windows than wmic)
  const cmd = `powershell.exe -NoProfile -Command "Get-Process -Name '${name.replace(/'/g, "''").replace(/\\.exe$/i, '')}' -ErrorAction SilentlyContinue | ForEach-Object { try { $_.PriorityClass = 'BelowNormal'; $_.Id } catch {} }"`
  try {
    const { stdout } = await execAsync(cmd, { windowsHide: true } as any)
    for (const line of stdout.split(/\r?\n/)) {
      const pid = parseInt(line.trim(), 10)
      if (Number.isFinite(pid) && pid > 0) lowered.push(pid)
    }
  } catch {
    // ignore
  }
  return lowered
}

export async function enableGamingMode(): Promise<{ ok: boolean; loweredCount: number; planChanged: boolean; error?: string }> {
  if (state.enabled) return { ok: true, loweredCount: state.loweredPids.length, planChanged: false }

  // 1) Snapshot current power plan so we can restore later
  state.previousPlanGuid = await getActivePlanGuid()

  // 2) Switch to high performance (best-effort)
  const planChanged = await setActivePlan(HIGH_PERFORMANCE_GUID)

  // 3) Lower priority of noisy processes
  const lowered: number[] = []
  for (const name of NOISY_PROCESS_NAMES) {
    const pids = await lowerProcessPriority(name)
    lowered.push(...pids)
  }

  state.loweredPids = lowered
  state.enabled = true
  state.startedAt = Date.now()
  logger().info({ planChanged, lowered: lowered.length }, 'gaming mode enabled')

  return { ok: true, loweredCount: lowered.length, planChanged }
}

export async function disableGamingMode(): Promise<{ ok: boolean; restored: boolean }> {
  if (!state.enabled) return { ok: true, restored: false }

  let restored = false
  if (state.previousPlanGuid) {
    restored = await setActivePlan(state.previousPlanGuid)
  }

  // Reset priorities back to Normal for what we touched.
  // We don't track names (PIDs may already be gone), so apply by name list again.
  for (const name of NOISY_PROCESS_NAMES) {
    const procName = name.replace(/\.exe$/i, '')
    const cmd = `powershell.exe -NoProfile -Command "Get-Process -Name '${procName}' -ErrorAction SilentlyContinue | ForEach-Object { try { $_.PriorityClass = 'Normal' } catch {} }"`
    try {
      await execAsync(cmd, { windowsHide: true } as any)
    } catch {
      // ignore
    }
  }

  state.enabled = false
  state.loweredPids = []
  state.previousPlanGuid = null
  state.startedAt = null
  logger().info({ restored }, 'gaming mode disabled')
  return { ok: true, restored }
}

export function getGamingModeStatus(): { enabled: boolean; startedAt: number | null; loweredCount: number } {
  return {
    enabled: state.enabled,
    startedAt: state.startedAt,
    loweredCount: state.loweredPids.length
  }
}

/**
 * RAM optimizer: trims working set of all processes to flush unused pages.
 * Roughly equivalent to closing/reopening apps. Requires admin for system processes.
 *
 * Uses Windows API SetProcessWorkingSetSize via PowerShell P/Invoke wrapper.
 */
export async function trimWorkingSets(): Promise<{ ok: boolean; freedBytes: number; error?: string }> {
  const script = `
$sig = '[DllImport("psapi.dll")] public static extern int EmptyWorkingSet(IntPtr hProcess);'
$mem = Add-Type -MemberDefinition $sig -Name PSAPI -Namespace Native -PassThru
$before = (Get-Counter '\\Memory\\Available Bytes' -ErrorAction SilentlyContinue).CounterSamples.CookedValue
Get-Process | ForEach-Object {
  try { $mem::EmptyWorkingSet($_.Handle) | Out-Null } catch {}
}
$after = (Get-Counter '\\Memory\\Available Bytes' -ErrorAction SilentlyContinue).CounterSamples.CookedValue
[long]($after - $before)
`.trim()

  try {
    const { stdout } = await execAsync(
      `powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "${script.replace(/"/g, '\\"').replace(/\n/g, '; ')}"`,
      { windowsHide: true, maxBuffer: 4 * 1024 * 1024 } as any
    )
    const freed = parseInt(stdout.trim(), 10) || 0
    return { ok: true, freedBytes: Math.max(0, freed) }
  } catch (err) {
    return { ok: false, freedBytes: 0, error: (err as Error).message }
  }
}
