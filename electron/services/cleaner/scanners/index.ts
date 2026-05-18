import path from 'path'
import os from 'os'
import { scanDirectoryTree, ScanResult } from './util'

function expand(p: string): string {
  return p.replace(/%([^%]+)%/g, (_, n) => process.env[n] ?? `%${n}%`)
}

export async function scanUserTemp(): Promise<ScanResult> {
  const roots = [
    os.tmpdir(),
    expand('%LOCALAPPDATA%\\Temp')
  ].filter(Boolean)
  return scanDirectoryTree({ category: 'user-temp', roots, minAgeMs: 60 * 60 * 1000 }) // older than 1h
}

export async function scanWindowsTemp(): Promise<ScanResult> {
  const root = path.join(process.env['SystemRoot'] ?? 'C:\\Windows', 'Temp')
  return scanDirectoryTree({ category: 'windows-temp', roots: [root], minAgeMs: 60 * 60 * 1000 })
}

export async function scanChrome(): Promise<ScanResult> {
  const base = expand('%LOCALAPPDATA%\\Google\\Chrome\\User Data')
  return scanDirectoryTree({
    category: 'browser-chrome',
    roots: [base],
    fileFilter: () => true,
    maxDepth: 5,
    // Only target *Cache* directories - filter via path
  }).then((r) => ({
    ...r,
    items: r.items.filter((i) => /\\Cache\\?|\\Code Cache\\?|\\GPUCache\\?/i.test(i.path))
  }))
}

export async function scanEdge(): Promise<ScanResult> {
  const base = expand('%LOCALAPPDATA%\\Microsoft\\Edge\\User Data')
  return scanDirectoryTree({
    category: 'browser-edge',
    roots: [base],
    maxDepth: 5
  }).then((r) => ({
    ...r,
    items: r.items.filter((i) => /\\Cache\\?|\\Code Cache\\?|\\GPUCache\\?/i.test(i.path))
  }))
}

export async function scanFirefox(): Promise<ScanResult> {
  const base = expand('%APPDATA%\\Mozilla\\Firefox\\Profiles')
  return scanDirectoryTree({
    category: 'browser-firefox',
    roots: [base],
    maxDepth: 6
  }).then((r) => ({
    ...r,
    items: r.items.filter((i) => /\\cache2\\?|\\startupCache\\?/i.test(i.path))
  }))
}

export async function scanBrave(): Promise<ScanResult> {
  const base = expand('%LOCALAPPDATA%\\BraveSoftware\\Brave-Browser\\User Data')
  return scanDirectoryTree({
    category: 'browser-brave',
    roots: [base],
    maxDepth: 5
  }).then((r) => ({
    ...r,
    items: r.items.filter((i) => /\\Cache\\?|\\Code Cache\\?|\\GPUCache\\?/i.test(i.path))
  }))
}

export async function scanPrefetch(): Promise<ScanResult> {
  const root = path.join(process.env['SystemRoot'] ?? 'C:\\Windows', 'Prefetch')
  return scanDirectoryTree({
    category: 'prefetch',
    roots: [root],
    fileFilter: (n) => n.toLowerCase().endsWith('.pf'),
    minAgeMs: 30 * 24 * 60 * 60 * 1000, // older than 30 days
    maxDepth: 1
  })
}

export async function scanThumbnails(): Promise<ScanResult> {
  const dir = expand('%LOCALAPPDATA%\\Microsoft\\Windows\\Explorer')
  return scanDirectoryTree({
    category: 'thumbnails',
    roots: [dir],
    fileFilter: (n) => /^thumbcache_.*\.db$/i.test(n) || /^iconcache_.*\.db$/i.test(n),
    maxDepth: 0
  })
}
