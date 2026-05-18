import { shell } from 'electron'
import fs from 'fs/promises'
import { exec } from 'child_process'
import { promisify } from 'util'
import type { ScanItem, CleanMode, CleanResult, CleanerCategoryId } from '../../types'
import { isProtected } from './whitelist'
import { runElevated } from '../elevation'
import { logger } from '../logger'

const execAsync = promisify(exec)

interface ExecuteContext {
  items: ScanItem[]
  mode: CleanMode
  onProgress?: (p: { phase: string; pct: number; message?: string }) => void
}

export interface ExecuteSummary {
  results: CleanResult[]
  totalBytes: number
  ok: boolean
}

/**
 * Execute deletion of selected items. Defensive checks:
 *  - Re-validate against HARD_WHITELIST (defense in depth)
 *  - Default mode = recycle (Electron shell.trashItem). Reversible.
 *  - permanent mode requires explicit confirmation upstream and uses fs.rm.
 *
 * Note: cross-volume / file-in-use cases are tolerated -- skipped, not fatal.
 */
export async function executeClean(ctx: ExecuteContext): Promise<ExecuteSummary> {
  const byCategory = new Map<CleanerCategoryId, ScanItem[]>()
  for (const item of ctx.items) {
    if (!byCategory.has(item.category)) byCategory.set(item.category, [])
    byCategory.get(item.category)!.push(item)
  }

  const results: CleanResult[] = []
  let totalBytes = 0
  let totalSeen = 0
  const totalAll = ctx.items.length

  for (const [category, items] of byCategory.entries()) {
    let bytes = 0
    let count = 0
    let errors = 0

    for (const item of items) {
      totalSeen++
      ctx.onProgress?.({
        phase: category,
        pct: Math.round((totalSeen / Math.max(1, totalAll)) * 100),
        message: item.path
      })

      if (isProtected(item.path)) {
        errors++
        continue
      }

      try {
        if (ctx.mode === 'recycle') {
          await shell.trashItem(item.path)
        } else {
          await fs.rm(item.path, { force: true, recursive: false })
        }
        bytes += item.size
        count++
      } catch (err) {
        errors++
        logger().debug({ err: (err as Error).message, path: item.path }, 'clean skip')
      }
    }

    totalBytes += bytes
    results.push({
      category,
      mode: ctx.mode,
      filesCount: count,
      bytesFreed: bytes,
      status: errors === 0 ? 'success' : count > 0 ? 'partial' : 'failed',
      error: errors > 0 ? `${errors} item(s) skipped/failed` : undefined
    })
  }

  return { results, totalBytes, ok: results.every((r) => r.status !== 'failed') }
}

/**
 * Special action: empty Recycle Bin per-user (does not require admin).
 */
export async function emptyRecycleBin(): Promise<CleanResult> {
  try {
    // PowerShell command -- works on Win10/11
    await execAsync('powershell.exe -NoProfile -Command "Clear-RecycleBin -Force -ErrorAction SilentlyContinue"', {
      windowsHide: true
    } as any)
    return {
      category: 'recycle-bin',
      mode: 'permanent',
      filesCount: 0,
      bytesFreed: 0,
      status: 'success'
    }
  } catch (err) {
    return {
      category: 'recycle-bin',
      mode: 'permanent',
      filesCount: 0,
      bytesFreed: 0,
      status: 'failed',
      error: (err as Error).message
    }
  }
}

/**
 * Special action: flush DNS cache (requires admin on Win10/11).
 */
export async function flushDnsCache(): Promise<CleanResult> {
  const result = await runElevated('ipconfig /flushdns', 'PulseOps DNS Flush')
  return {
    category: 'dns-cache',
    mode: 'permanent',
    filesCount: 0,
    bytesFreed: 0,
    status: result.ok ? 'success' : 'failed',
    error: result.error
  }
}
