import { exec } from 'child_process'
import { promisify } from 'util'
import path from 'path'
import fs from 'fs/promises'

const execAsync = promisify(exec)

export interface StartupEntry {
  id: string
  scope: 'HKCU' | 'HKLM' | 'StartupFolder'
  name: string
  command: string
  disabled: boolean
}

const RUN_KEYS = [
  { scope: 'HKCU' as const, key: 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' },
  { scope: 'HKLM' as const, key: 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' }
]

const DISABLED_PREFIX = '__pulseops_disabled__'

export async function listStartup(): Promise<StartupEntry[]> {
  const entries: StartupEntry[] = []

  // Registry entries
  for (const { scope, key } of RUN_KEYS) {
    try {
      const { stdout } = await execAsync(`reg query "${key}"`, { windowsHide: true } as any)
      const lines = stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
      for (const line of lines) {
        // Format: "Name    REG_SZ    Value"
        const m = line.match(/^(.+?)\s{2,}REG_\w+\s{2,}(.+)$/)
        if (!m) continue
        const name = m[1].trim()
        const value = m[2].trim()
        const disabled = name.startsWith(DISABLED_PREFIX)
        entries.push({
          id: `${scope}::${name}`,
          scope,
          name: disabled ? name.slice(DISABLED_PREFIX.length) : name,
          command: value,
          disabled
        })
      }
    } catch {
      // key may not exist on every system
    }
  }

  // Startup folder (per-user)
  const startupDir = path.join(
    process.env['APPDATA'] ?? '',
    'Microsoft\\Windows\\Start Menu\\Programs\\Startup'
  )
  try {
    const files = await fs.readdir(startupDir)
    for (const file of files) {
      const full = path.join(startupDir, file)
      const disabled = file.startsWith(DISABLED_PREFIX)
      entries.push({
        id: `StartupFolder::${file}`,
        scope: 'StartupFolder',
        name: disabled ? file.slice(DISABLED_PREFIX.length) : file,
        command: full,
        disabled
      })
    }
  } catch {
    // ignore
  }

  return entries
}

export async function toggleStartup(
  id: string,
  disabled: boolean
): Promise<{ ok: boolean; error?: string }> {
  const [scope, ...rest] = id.split('::')
  const name = rest.join('::')

  if (scope === 'HKCU' || scope === 'HKLM') {
    const key =
      scope === 'HKCU'
        ? 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
        : 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
    try {
      // Read current value
      const { stdout } = await execAsync(`reg query "${key}" /v "${name}"`, { windowsHide: true } as any)
      const m = stdout.match(/REG_\w+\s+(.+)/)
      if (!m) return { ok: false, error: 'value not found' }
      const value = m[1].trim()
      const newName = disabled ? DISABLED_PREFIX + name : name.replace(DISABLED_PREFIX, '')
      // Delete original and re-add with new name (only way to "rename" in reg)
      await execAsync(`reg delete "${key}" /v "${name}" /f`, { windowsHide: true } as any)
      await execAsync(
        `reg add "${key}" /v "${newName}" /t REG_SZ /d "${value.replace(/"/g, '\\"')}" /f`,
        { windowsHide: true } as any
      )
      return { ok: true }
    } catch (err) {
      return { ok: false, error: (err as Error).message }
    }
  }

  if (scope === 'StartupFolder') {
    const dir = path.join(
      process.env['APPDATA'] ?? '',
      'Microsoft\\Windows\\Start Menu\\Programs\\Startup'
    )
    try {
      const oldPath = path.join(dir, name)
      const baseName = name.replace(DISABLED_PREFIX, '')
      const newName = disabled ? DISABLED_PREFIX + baseName : baseName
      const newPath = path.join(dir, newName)
      await fs.rename(oldPath, newPath)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: (err as Error).message }
    }
  }

  return { ok: false, error: 'unknown scope' }
}
