/**
 * Format bytes into human-readable string.
 */
export function formatBytes(bytes: number, fraction = 1): string {
  if (!isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  let i = 0
  let n = bytes
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024
    i++
  }
  return `${n.toFixed(fraction)} ${units[i]}`
}

export function formatBytesPerSec(bps: number): string {
  return formatBytes(bps, 1) + '/s'
}

export function formatPercent(p: number, fraction = 0): string {
  return `${p.toFixed(fraction)}%`
}

export function formatGhz(speed: number | null | undefined): string {
  if (speed == null) return 'N/A'
  return `${speed.toFixed(2)} GHz`
}

export function formatTemp(t: number | null | undefined): string {
  if (t == null) return 'N/A'
  return `${t.toFixed(0)}°C`
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

export function relativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp
  if (diff < 60_000) return `${Math.round(diff / 1000)}s lalu`
  if (diff < 3600_000) return `${Math.round(diff / 60_000)}m lalu`
  if (diff < 86_400_000) return `${Math.round(diff / 3600_000)}j lalu`
  return new Date(timestamp).toLocaleString()
}
