import { app } from 'electron'
import path from 'path'
import fs from 'fs'

/**
 * Resolve true-portable data directory.
 *
 * Strategy:
 *  - If running from electron-builder portable target, PORTABLE_EXECUTABLE_FILE is set
 *    by the launcher and points to the original .exe (e.g. on flashdisk).
 *    Use its dirname/data so DB & settings live next to the .exe.
 *  - Otherwise (dev or installer), use the directory of the executable.
 *  - If that location is not writable (Program Files, CD-ROM), fall back to
 *    %APPDATA%/PulseOps and emit a warning flag so UI can show banner.
 */

let resolved: { dataDir: string; isFallback: boolean } | null = null

export function getDataDir(): string {
  return resolveDataDir().dataDir
}

export function isPortableFallback(): boolean {
  return resolveDataDir().isFallback
}

export function resolveDataDir(): { dataDir: string; isFallback: boolean } {
  if (resolved) return resolved

  const portableExe = process.env.PORTABLE_EXECUTABLE_FILE
  const baseExe = portableExe ?? app.getPath('exe')
  const preferred = path.join(path.dirname(baseExe), 'data')

  let dataDir = preferred
  let isFallback = false

  try {
    fs.mkdirSync(dataDir, { recursive: true })
    // probe write
    const probe = path.join(dataDir, '.write-probe')
    fs.writeFileSync(probe, 'ok')
    fs.unlinkSync(probe)
  } catch {
    // fall back to APPDATA
    const fallback = path.join(app.getPath('appData'), 'PulseOps')
    fs.mkdirSync(fallback, { recursive: true })
    dataDir = fallback
    isFallback = true
  }

  resolved = { dataDir, isFallback }
  return resolved
}

export function getDbPath(): string {
  return path.join(getDataDir(), 'pulseops.db')
}

export function getLogDir(): string {
  const dir = path.join(getDataDir(), 'logs')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

export function getResourcesBin(name: string): string {
  // In dev, electron-vite serves from project root; in prod it's process.resourcesPath/bin
  const isDev = !app.isPackaged
  if (isDev) {
    return path.join(process.cwd(), 'resources', 'bin', name)
  }
  return path.join(process.resourcesPath, 'bin', name)
}
