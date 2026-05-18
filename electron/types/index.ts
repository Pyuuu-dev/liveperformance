/**
 * Shared types between main and renderer.
 * Renderer accesses these via the @shared alias.
 */

export type { AiProvider, AiProviderConfig, AiAskResult, Recommendation, RecAction, RecSeverity, RecCategory, SnapshotSlim } from './ai'

export interface CpuSample {
  usage: number // 0-100
  perCore: number[] // 0-100
  temperature: number | null // celsius, null when not supported
  speedGhz: number | null
}

export interface MemorySample {
  total: number // bytes
  used: number // bytes
  free: number // bytes
  swapTotal: number
  swapUsed: number
  percent: number
}

export interface GpuSample {
  index: number
  vendor: 'nvidia' | 'amd' | 'intel' | 'unknown'
  name: string
  utilization: number | null
  memoryUsed: number | null // bytes
  memoryTotal: number | null
  temperature: number | null
  powerDraw: number | null
  fanSpeed: number | null
}

export interface NetworkSample {
  iface: string
  rxSec: number // bytes/sec
  txSec: number
  rxTotal: number
  txTotal: number
}

export interface DiskUsageSample {
  fs: string
  mount: string
  size: number
  used: number
  free: number
  percent: number
}

export interface DiskIOSample {
  rIO: number // ops/sec
  wIO: number
  rBytesSec: number
  wBytesSec: number
}

export interface ProcessSample {
  pid: number
  name: string
  cpu: number // %
  memory: number // bytes
  user: string | null
  command: string | null
}

export interface FastTickPayload {
  t: number
  cpu: CpuSample
  memory: MemorySample
  gpus: GpuSample[]
  network: NetworkSample[]
}

export interface SlowTickPayload {
  t: number
  diskUsage: DiskUsageSample[]
  diskIO: DiskIOSample
  processes: ProcessSample[]
}

export type MonitorTick =
  | { kind: 'fast'; payload: FastTickPayload }
  | { kind: 'slow'; payload: SlowTickPayload }

export interface SystemInfo {
  os: {
    platform: string
    release: string
    distro: string
    arch: string
    hostname: string
  }
  cpu: {
    manufacturer: string
    brand: string
    cores: number
    physicalCores: number
    speedGhz: number
  }
  gpus: Array<{
    vendor: string
    name: string
    vramTotal: number | null
  }>
  totalMemory: number
  disks: Array<{
    device: string
    type: string
    name: string
    size: number
  }>
}

// ---- Cleaner ----
export type CleanerCategoryId =
  | 'user-temp'
  | 'windows-temp'
  | 'browser-chrome'
  | 'browser-edge'
  | 'browser-firefox'
  | 'browser-brave'
  | 'recycle-bin'
  | 'prefetch'
  | 'thumbnails'
  | 'dns-cache'

export interface CleanerCategory {
  id: CleanerCategoryId
  name: string
  description: string
  defaultEnabled: boolean
  requiresAdmin: boolean
  isAction?: boolean // true for things like dns-cache flush (no files)
}

export interface ScanItem {
  id: string
  category: CleanerCategoryId
  path: string
  size: number
  modifiedAt: number
  protected: boolean
  inUse?: boolean
}

export interface ScanReport {
  startedAt: number
  finishedAt: number
  perCategory: Record<CleanerCategoryId, { count: number; bytes: number }>
  items: ScanItem[]
  totalBytes: number
  totalCount: number
}

export type CleanMode = 'recycle' | 'permanent'

export interface CleanResult {
  category: CleanerCategoryId
  mode: CleanMode
  filesCount: number
  bytesFreed: number
  status: 'success' | 'partial' | 'failed'
  error?: string
}

// ---- Settings ----
export interface AppSettings {
  theme: 'dark' | 'light'
  locale: 'id' | 'en'
  startMinimized: boolean
  closeToTray: boolean
  widget: {
    visible: boolean
    x: number | null
    y: number | null
    locked: boolean
  }
}

// ---- Gaming Mode / Optimization ----
export interface GamingModeStatus {
  enabled: boolean
  startedAt: number | null
  loweredCount: number
}

export interface GamingModeResult {
  ok: boolean
  loweredCount: number
  planChanged: boolean
  error?: string
}

export interface RamTrimResult {
  ok: boolean
  freedBytes: number
  error?: string
}

// ---- Disk Health ----
export interface DiskHealthEntry {
  device: string
  model: string
  serial: string | null
  protocol: string
  capacityBytes: number | null
  status: 'PASSED' | 'FAILED' | 'UNKNOWN'
  temperature: number | null
  powerOnHours: number | null
  reallocatedSectors: number | null
  pendingSectors: number | null
  uncorrectableErrors: number | null
  warnings: string[]
}

// ---- Scheduler ----
export interface SchedulerConfig {
  enabled: boolean
  intervalHours: number
  categories: CleanerCategoryId[]
  lastRunAt: number | null
}

// ---- IPC channels ----
export interface IpcApi {
  system: {
    info: () => Promise<SystemInfo>
    quit: () => void
    minimize: () => void
    maximize: () => void
    closeToTray: () => void
    elevate: (action: string) => Promise<{ ok: boolean; error?: string }>
    appVersion: () => Promise<string>
    portableFallback: () => Promise<{ fallback: boolean }>
  }
  monitor: {
    start: (categories: ('fast' | 'slow')[]) => Promise<void>
    stop: (categories: ('fast' | 'slow')[]) => Promise<void>
    onTick: (cb: (tick: MonitorTick) => void) => () => void
    onError: (cb: (err: { source: string; message: string }) => void) => () => void
  }
  process: {
    kill: (pid: number) => Promise<{ ok: boolean; error?: string }>
  }
  cleaner: {
    listCategories: () => Promise<CleanerCategory[]>
    scan: (categories: CleanerCategoryId[]) => Promise<ScanReport>
    execute: (
      itemIds: string[],
      mode: CleanMode
    ) => Promise<{ ok: boolean; results: CleanResult[]; totalBytes: number }>
    onProgress: (cb: (p: { phase: string; pct: number; message?: string }) => void) => () => void
    history: () => Promise<
      Array<{
        id: number
        timestamp: number
        category: string
        mode: string
        filesCount: number
        bytesFreed: number
        status: string
      }>
    >
  }
  startup: {
    list: () => Promise<
      Array<{
        id: string
        scope: 'HKCU' | 'HKLM' | 'StartupFolder'
        name: string
        command: string
        disabled: boolean
      }>
    >
    toggle: (id: string, disabled: boolean) => Promise<{ ok: boolean; error?: string }>
  }
  settings: {
    get: () => Promise<AppSettings>
    set: (patch: Partial<AppSettings>) => Promise<AppSettings>
  }
  widget: {
    show: () => void
    hide: () => void
    toggle: () => void
  }
  gaming: {
    enable: () => Promise<GamingModeResult>
    disable: () => Promise<{ ok: boolean; restored: boolean }>
    status: () => Promise<GamingModeStatus>
  }
  ram: {
    trim: () => Promise<RamTrimResult>
  }
  disk: {
    health: () => Promise<DiskHealthEntry[]>
    smartctlAvailable: () => Promise<boolean>
  }
  notifications: {
    setEnabled: (b: boolean) => Promise<{ ok: boolean }>
    isEnabled: () => Promise<boolean>
  }
  scheduler: {
    get: () => Promise<SchedulerConfig>
    set: (patch: Partial<SchedulerConfig>) => Promise<SchedulerConfig>
    runNow: () => Promise<{ ok: boolean; bytesFreed: number; filesCount: number }>
  }
  ai: {
    analyze: () => Promise<{ snapshot: import('./ai').SnapshotSlim; recommendations: import('./ai').Recommendation[] }>
    explain: (ruleId: string) => Promise<{ rule: any; state: any }>
    status: () => Promise<{ configured: boolean; provider: import('./ai').AiProvider | null; model: string | null; encrypted: boolean }>
    setConfig: (cfg: Partial<import('./ai').AiProviderConfig>) => Promise<{ configured: boolean; provider: import('./ai').AiProvider | null; model: string | null; encrypted: boolean }>
    clearConfig: () => Promise<{ configured: boolean; provider: import('./ai').AiProvider | null; model: string | null; encrypted: boolean }>
    test: () => Promise<import('./ai').AiAskResult>
    ask: (query: string, includeSnapshot?: boolean) => Promise<import('./ai').AiAskResult>
    intent: (intent: string, payload?: unknown) => Promise<{ ok: boolean; error?: string }>
  }
}

declare global {
  interface Window {
    pulseops: IpcApi
  }
}
