import type { CleanerCategory, CleanerCategoryId, ScanItem, ScanReport, CleanMode } from '../../types'
import { isProtected } from './whitelist'
import {
  scanUserTemp,
  scanWindowsTemp,
  scanChrome,
  scanEdge,
  scanFirefox,
  scanBrave,
  scanPrefetch,
  scanThumbnails
} from './scanners'
import { executeClean, emptyRecycleBin, flushDnsCache } from './executor'
import { cleanupHistory, scanCache } from '../db'

export const CATEGORIES: CleanerCategory[] = [
  {
    id: 'user-temp',
    name: 'User Temp',
    description: 'Folder %TEMP% milik user (file lebih lama dari 1 jam)',
    defaultEnabled: true,
    requiresAdmin: false
  },
  {
    id: 'windows-temp',
    name: 'Windows Temp',
    description: 'C:\\Windows\\Temp (perlu admin saat menghapus)',
    defaultEnabled: true,
    requiresAdmin: true
  },
  {
    id: 'browser-chrome',
    name: 'Cache Chrome',
    description: 'Cache & Code Cache Google Chrome',
    defaultEnabled: true,
    requiresAdmin: false
  },
  {
    id: 'browser-edge',
    name: 'Cache Microsoft Edge',
    description: 'Cache & Code Cache Microsoft Edge',
    defaultEnabled: true,
    requiresAdmin: false
  },
  {
    id: 'browser-firefox',
    name: 'Cache Firefox',
    description: 'cache2 dan startupCache Mozilla Firefox',
    defaultEnabled: true,
    requiresAdmin: false
  },
  {
    id: 'browser-brave',
    name: 'Cache Brave',
    description: 'Cache & Code Cache Brave Browser',
    defaultEnabled: true,
    requiresAdmin: false
  },
  {
    id: 'recycle-bin',
    name: 'Recycle Bin',
    description: 'Mengosongkan Recycle Bin (PERMANEN, tidak bisa di-undo)',
    defaultEnabled: false,
    requiresAdmin: false,
    isAction: true
  },
  {
    id: 'prefetch',
    name: 'Prefetch (>30 hari)',
    description: 'C:\\Windows\\Prefetch *.pf yang lebih lama dari 30 hari (perlu admin)',
    defaultEnabled: false,
    requiresAdmin: true
  },
  {
    id: 'thumbnails',
    name: 'Thumbnail Cache',
    description: 'thumbcache_*.db dan iconcache_*.db (akan dibuat ulang otomatis)',
    defaultEnabled: false,
    requiresAdmin: false
  },
  {
    id: 'dns-cache',
    name: 'Flush DNS Cache',
    description: 'Membersihkan cache DNS via ipconfig /flushdns (perlu admin)',
    defaultEnabled: false,
    requiresAdmin: true,
    isAction: true
  }
]

const SCANNERS: Record<CleanerCategoryId, (() => Promise<{ items: ScanItem[]; totalBytes: number; totalCount: number }>) | null> = {
  'user-temp': scanUserTemp,
  'windows-temp': scanWindowsTemp,
  'browser-chrome': scanChrome,
  'browser-edge': scanEdge,
  'browser-firefox': scanFirefox,
  'browser-brave': scanBrave,
  'recycle-bin': null,
  prefetch: scanPrefetch,
  thumbnails: scanThumbnails,
  'dns-cache': null
}

export async function listCategories(): Promise<CleanerCategory[]> {
  return CATEGORIES
}

export async function scan(categories: CleanerCategoryId[]): Promise<ScanReport> {
  const startedAt = Date.now()
  const items: ScanItem[] = []
  const perCategory: ScanReport['perCategory'] = {} as ScanReport['perCategory']
  let totalBytes = 0
  let totalCount = 0

  for (const cat of categories) {
    const scanner = SCANNERS[cat]
    if (!scanner) {
      perCategory[cat] = { count: 0, bytes: 0 }
      continue
    }
    try {
      const r = await scanner()
      // Re-flag protected items defensively
      const flagged = r.items.map((i) => ({ ...i, protected: isProtected(i.path) }))
      items.push(...flagged)
      perCategory[cat] = { count: r.totalCount, bytes: r.totalBytes }
      totalBytes += r.totalBytes
      totalCount += r.totalCount
      scanCache.set(cat, r.totalCount, r.totalBytes)
    } catch (err) {
      perCategory[cat] = { count: 0, bytes: 0 }
    }
  }

  return {
    startedAt,
    finishedAt: Date.now(),
    perCategory,
    items,
    totalBytes,
    totalCount
  }
}

export async function execute(
  itemsAll: ScanItem[],
  itemIds: string[],
  mode: CleanMode,
  onProgress?: (p: { phase: string; pct: number; message?: string }) => void
): Promise<{ ok: boolean; results: any[]; totalBytes: number }> {
  const wanted = new Set(itemIds)
  const items = itemsAll.filter((i) => wanted.has(i.id) && !i.protected)

  // Run regular file deletion
  const summary = await executeClean({ items, mode, onProgress })

  // Audit log per category
  for (const r of summary.results) {
    cleanupHistory.log({
      category: r.category,
      mode: r.mode,
      filesCount: r.filesCount,
      bytesFreed: r.bytesFreed,
      status: r.status,
      error: r.error
    })
  }

  return { ok: summary.ok, results: summary.results, totalBytes: summary.totalBytes }
}

/** For one-off action categories (recycle bin, dns flush). */
export async function runAction(category: CleanerCategoryId): Promise<any> {
  if (category === 'recycle-bin') {
    const r = await emptyRecycleBin()
    cleanupHistory.log({
      category: r.category,
      mode: r.mode,
      filesCount: r.filesCount,
      bytesFreed: r.bytesFreed,
      status: r.status,
      error: r.error
    })
    return r
  }
  if (category === 'dns-cache') {
    const r = await flushDnsCache()
    cleanupHistory.log({
      category: r.category,
      mode: r.mode,
      filesCount: r.filesCount,
      bytesFreed: r.bytesFreed,
      status: r.status,
      error: r.error
    })
    return r
  }
  return { status: 'failed', error: 'unknown action' }
}
