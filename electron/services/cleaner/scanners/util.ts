import fs from 'fs/promises'
import path from 'path'
import crypto from 'crypto'
import type { ScanItem, CleanerCategoryId } from '../../../types'
import { isProtected, isUnder } from '../whitelist'

interface ScanContext {
  category: CleanerCategoryId
  roots: string[]
  /** If a regex is set, only files matching it are added (e.g. .pf for prefetch). */
  fileFilter?: (name: string) => boolean
  /** Skip files newer than `now - minAgeMs`. */
  minAgeMs?: number
  /** Maximum recursion depth. 0 = only direct children. */
  maxDepth?: number
  /** Soft cap on files collected (avoid huge UIs); we still report the total bytes. */
  maxItems?: number
}

export interface ScanResult {
  items: ScanItem[]
  totalBytes: number
  totalCount: number
}

function makeId(category: string, p: string): string {
  return crypto.createHash('sha1').update(category + ':' + p).digest('hex').slice(0, 16)
}

async function safeStat(p: string): Promise<{ size: number; mtimeMs: number; isFile: boolean; isDir: boolean } | null> {
  try {
    const s = await fs.lstat(p)
    return {
      size: s.size,
      mtimeMs: s.mtimeMs,
      isFile: s.isFile(),
      isDir: s.isDirectory()
    }
  } catch {
    return null
  }
}

export async function scanDirectoryTree(ctx: ScanContext): Promise<ScanResult> {
  const items: ScanItem[] = []
  let totalBytes = 0
  let totalCount = 0
  const now = Date.now()
  const maxDepth = ctx.maxDepth ?? 6
  const maxItems = ctx.maxItems ?? 5000

  for (const root of ctx.roots) {
    await walk(root, 0)
  }

  return { items, totalBytes, totalCount }

  async function walk(dir: string, depth: number): Promise<void> {
    if (depth > maxDepth) return
    let entries: string[] = []
    try {
      entries = await fs.readdir(dir)
    } catch {
      return
    }
    for (const name of entries) {
      const full = path.join(dir, name)
      // Defensive guard: never escape the declared root, never touch whitelist.
      if (!ctx.roots.some((r) => isUnder(r, full))) continue
      if (isProtected(full)) continue

      const st = await safeStat(full)
      if (!st) continue

      if (st.isDir) {
        await walk(full, depth + 1)
        continue
      }

      if (!st.isFile) continue
      if (ctx.fileFilter && !ctx.fileFilter(name)) continue
      if (ctx.minAgeMs && now - st.mtimeMs < ctx.minAgeMs) continue

      totalBytes += st.size
      totalCount += 1

      if (items.length < maxItems) {
        items.push({
          id: makeId(ctx.category, full),
          category: ctx.category,
          path: full,
          size: st.size,
          modifiedAt: st.mtimeMs,
          protected: false
        })
      }
    }
  }
}
