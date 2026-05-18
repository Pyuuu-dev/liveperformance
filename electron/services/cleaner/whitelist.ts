import os from 'os'
import path from 'path'

/**
 * HARD whitelist - paths that the cleaner is NEVER allowed to touch,
 * even if a scanner accidentally targets them. Defensive double-check.
 */
function expandPath(p: string): string {
  return p.replace(/%([^%]+)%/g, (_, name) => process.env[name] ?? `%${name}%`)
}

const RAW_HARD_WHITELIST = [
  'C:\\Windows\\System32',
  'C:\\Windows\\SysWOW64',
  'C:\\Windows\\WinSxS',
  '%LOCALAPPDATA%\\Microsoft\\Windows\\WindowsApps',
  '%APPDATA%\\Microsoft\\Crypto',
  '%APPDATA%\\Microsoft\\Protect',
  '%USERPROFILE%\\Documents',
  '%USERPROFILE%\\Pictures',
  '%USERPROFILE%\\Desktop',
  '%USERPROFILE%\\Downloads',
  '%USERPROFILE%\\Videos',
  '%USERPROFILE%\\Music',
  // Plus user profile root itself
  os.homedir()
]

export const HARD_WHITELIST: string[] = RAW_HARD_WHITELIST.map(expandPath).map((p) =>
  path.normalize(p).toLowerCase()
)

/**
 * Returns true if the given path is INSIDE any of the protected directories
 * (or equals one of them). Path comparison is case-insensitive on Windows.
 */
export function isProtected(targetPath: string, extra: string[] = []): boolean {
  const norm = path.normalize(targetPath).toLowerCase()
  const all = HARD_WHITELIST.concat(extra.map((p) => path.normalize(p).toLowerCase()))
  for (const wl of all) {
    if (norm === wl) return true
    // Need to ensure norm is a strict child of wl
    const sep = wl.endsWith(path.sep) ? wl : wl + path.sep
    if (norm.startsWith(sep)) return true
  }
  return false
}

/**
 * Returns true if `targetPath` is *under* `parent` -- used by scanners to make
 * sure they never escape their declared root.
 */
export function isUnder(parent: string, targetPath: string): boolean {
  const p = path.normalize(parent).toLowerCase()
  const t = path.normalize(targetPath).toLowerCase()
  if (t === p) return true
  const sep = p.endsWith(path.sep) ? p : p + path.sep
  return t.startsWith(sep)
}
