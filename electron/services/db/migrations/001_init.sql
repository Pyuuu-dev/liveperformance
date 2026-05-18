PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS _migrations (
  version    INTEGER PRIMARY KEY,
  applied_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS monitor_session (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  started_at  INTEGER NOT NULL,
  ended_at    INTEGER NOT NULL,
  app_version TEXT NOT NULL,
  os_version  TEXT
);

CREATE TABLE IF NOT EXISTS monitor_samples (
  session_id  INTEGER NOT NULL,
  t           INTEGER NOT NULL,
  category    TEXT NOT NULL,
  payload     TEXT NOT NULL,
  PRIMARY KEY (session_id, t, category),
  FOREIGN KEY (session_id) REFERENCES monitor_session(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_samples_session_t ON monitor_samples(session_id, t);

CREATE TABLE IF NOT EXISTS cleanup_history (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp    INTEGER NOT NULL,
  category     TEXT NOT NULL,
  mode         TEXT NOT NULL,
  files_count  INTEGER NOT NULL,
  bytes_freed  INTEGER NOT NULL,
  status       TEXT NOT NULL,
  error        TEXT,
  details_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_cleanup_ts ON cleanup_history(timestamp DESC);

CREATE TABLE IF NOT EXISTS scan_cache (
  category    TEXT PRIMARY KEY,
  scanned_at  INTEGER NOT NULL,
  files_count INTEGER NOT NULL,
  total_bytes INTEGER NOT NULL,
  ttl_seconds INTEGER NOT NULL DEFAULT 300
);

CREATE TABLE IF NOT EXISTS user_whitelist (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  path       TEXT NOT NULL UNIQUE,
  reason     TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS startup_state (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  scope      TEXT NOT NULL,
  name       TEXT NOT NULL,
  command    TEXT NOT NULL,
  disabled   INTEGER NOT NULL DEFAULT 0,
  backup     TEXT,
  updated_at INTEGER NOT NULL,
  UNIQUE(scope, name)
);
