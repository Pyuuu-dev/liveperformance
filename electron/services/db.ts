import Database from 'better-sqlite3'
import fs from 'fs'
import path from 'path'
import { getDbPath } from './paths'
import { logger } from './logger'

let db: Database.Database | null = null

export function getDb(): Database.Database {
  if (db) return db
  const file = getDbPath()
  db = new Database(file)
  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = NORMAL')
  db.pragma('foreign_keys = ON')
  runMigrations(db)
  return db
}

function runMigrations(d: Database.Database): void {
  d.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      version    INTEGER PRIMARY KEY,
      applied_at INTEGER NOT NULL
    );
  `)

  // In packaged app, migrations are in app.asar/electron/services/db/migrations.
  // We resolve relative to __dirname (out/main when packaged).
  const candidates = [
    path.join(__dirname, '..', '..', 'electron', 'services', 'db', 'migrations'),
    path.join(__dirname, '..', 'services', 'db', 'migrations'),
    path.join(process.cwd(), 'electron', 'services', 'db', 'migrations')
  ]

  let migrationsDir: string | null = null
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      migrationsDir = c
      break
    }
  }

  if (!migrationsDir) {
    // Fallback: inline init (avoids breaking when packaged path differs)
    runInlineInit(d)
    markVersion(d, 1)
    return
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort()

  const applied = new Set(
    d.prepare('SELECT version FROM _migrations').all().map((r: any) => r.version as number)
  )

  for (const file of files) {
    const m = file.match(/^(\d+)_/)
    if (!m) continue
    const version = parseInt(m[1], 10)
    if (applied.has(version)) continue
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8')
    const tx = d.transaction(() => {
      d.exec(sql)
      d.prepare('INSERT INTO _migrations(version, applied_at) VALUES (?, ?)').run(
        version,
        Date.now()
      )
    })
    try {
      tx()
      logger().info({ version, file }, 'migration applied')
    } catch (err) {
      logger().error({ err, file }, 'migration failed')
      throw err
    }
  }
}

function markVersion(d: Database.Database, version: number): void {
  d.prepare('INSERT OR IGNORE INTO _migrations(version, applied_at) VALUES (?, ?)').run(
    version,
    Date.now()
  )
}

function runInlineInit(d: Database.Database): void {
  d.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS monitor_session (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at INTEGER NOT NULL, ended_at INTEGER NOT NULL,
      app_version TEXT NOT NULL, os_version TEXT
    );
    CREATE TABLE IF NOT EXISTS monitor_samples (
      session_id INTEGER NOT NULL, t INTEGER NOT NULL,
      category TEXT NOT NULL, payload TEXT NOT NULL,
      PRIMARY KEY (session_id, t, category)
    );
    CREATE TABLE IF NOT EXISTS cleanup_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp INTEGER NOT NULL, category TEXT NOT NULL, mode TEXT NOT NULL,
      files_count INTEGER NOT NULL, bytes_freed INTEGER NOT NULL,
      status TEXT NOT NULL, error TEXT, details_json TEXT
    );
    CREATE TABLE IF NOT EXISTS scan_cache (
      category TEXT PRIMARY KEY, scanned_at INTEGER NOT NULL,
      files_count INTEGER NOT NULL, total_bytes INTEGER NOT NULL,
      ttl_seconds INTEGER NOT NULL DEFAULT 300
    );
    CREATE TABLE IF NOT EXISTS user_whitelist (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      path TEXT NOT NULL UNIQUE, reason TEXT, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS startup_state (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scope TEXT NOT NULL, name TEXT NOT NULL, command TEXT NOT NULL,
      disabled INTEGER NOT NULL DEFAULT 0, backup TEXT, updated_at INTEGER NOT NULL,
      UNIQUE(scope, name)
    );
  `)
}

// ----- High level API -----
export const settings = {
  get<T = unknown>(key: string, fallback: T): T {
    const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined
    if (!row) return fallback
    try {
      return JSON.parse(row.value) as T
    } catch {
      return fallback
    }
  },
  set(key: string, value: unknown): void {
    getDb()
      .prepare(
        `INSERT INTO settings(key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`
      )
      .run(key, JSON.stringify(value), Date.now())
  }
}

export const cleanupHistory = {
  log(record: {
    category: string
    mode: string
    filesCount: number
    bytesFreed: number
    status: string
    error?: string
    details?: unknown
  }): void {
    getDb()
      .prepare(
        `INSERT INTO cleanup_history(timestamp,category,mode,files_count,bytes_freed,status,error,details_json)
         VALUES (?,?,?,?,?,?,?,?)`
      )
      .run(
        Date.now(),
        record.category,
        record.mode,
        record.filesCount,
        record.bytesFreed,
        record.status,
        record.error ?? null,
        record.details ? JSON.stringify(record.details) : null
      )
    // prune to 200 latest
    getDb()
      .prepare(
        `DELETE FROM cleanup_history WHERE id NOT IN
         (SELECT id FROM cleanup_history ORDER BY timestamp DESC LIMIT 200)`
      )
      .run()
  },
  list(limit = 50): Array<{
    id: number
    timestamp: number
    category: string
    mode: string
    filesCount: number
    bytesFreed: number
    status: string
  }> {
    return getDb()
      .prepare(
        `SELECT id, timestamp, category, mode, files_count as filesCount,
                bytes_freed as bytesFreed, status
         FROM cleanup_history ORDER BY timestamp DESC LIMIT ?`
      )
      .all(limit) as any
  }
}

export const scanCache = {
  get(category: string): { count: number; bytes: number; scannedAt: number } | null {
    const row = getDb()
      .prepare('SELECT files_count, total_bytes, scanned_at, ttl_seconds FROM scan_cache WHERE category=?')
      .get(category) as any
    if (!row) return null
    if (Date.now() - row.scanned_at > row.ttl_seconds * 1000) return null
    return { count: row.files_count, bytes: row.total_bytes, scannedAt: row.scanned_at }
  },
  set(category: string, count: number, bytes: number, ttlSeconds = 300): void {
    getDb()
      .prepare(
        `INSERT INTO scan_cache(category,scanned_at,files_count,total_bytes,ttl_seconds)
         VALUES(?,?,?,?,?)
         ON CONFLICT(category) DO UPDATE SET
           scanned_at=excluded.scanned_at,
           files_count=excluded.files_count,
           total_bytes=excluded.total_bytes,
           ttl_seconds=excluded.ttl_seconds`
      )
      .run(category, Date.now(), count, bytes, ttlSeconds)
  }
}

export function closeDb(): void {
  if (db) {
    db.close()
    db = null
  }
}
