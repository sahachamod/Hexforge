import { app } from 'electron'
import { join } from 'path'
import { existsSync, unlinkSync, statSync } from 'fs'

let sqlite: any = null

export function getDbPath(): string {
  return join(app.getPath('userData'), 'omega.db')
}

export function hasPreviousSession(): boolean {
  const dbPath = getDbPath()
  if (!existsSync(dbPath)) return false
  try {
    const stat = statSync(dbPath)
    if (stat.size < 8192) return false
    const Database = (globalThis as any).__non_webpack_require__
      ? (globalThis as any).__non_webpack_require__('better-sqlite3')
      : require('better-sqlite3')
    const tmpDb = new Database(dbPath, { readonly: true })
    try {
      const row = tmpDb.prepare('SELECT COUNT(*) as count FROM http_transactions').get() as any
      return row && row.count > 0
    } finally {
      tmpDb.close()
    }
  } catch {
    return false
  }
}

export function wipePreviousSession(): void {
  const dbPath = getDbPath()
  if (sqlite) {
    sqlite.close()
    sqlite = null
  }
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const p = dbPath + suffix
    try { if (existsSync(p)) unlinkSync(p) } catch {}
  }
}

export function getSessionStats(): { projects: number; requests: number; findings: number; lastActivity: string | null } {
  const dbPath = getDbPath()
  try {
    const Database = (globalThis as any).__non_webpack_require__
      ? (globalThis as any).__non_webpack_require__('better-sqlite3')
      : require('better-sqlite3')
    const tmpDb = new Database(dbPath, { readonly: true })
    try {
      const projects = (tmpDb.prepare('SELECT COUNT(*) as c FROM projects').get() as any)?.c || 0
      const requests = (tmpDb.prepare('SELECT COUNT(*) as c FROM http_transactions').get() as any)?.c || 0
      const findings = (tmpDb.prepare('SELECT COUNT(*) as c FROM findings').get() as any)?.c || 0
      const lastRow = tmpDb.prepare('SELECT MAX(timestamp) as ts FROM http_transactions').get() as any
      return { projects, requests, findings, lastActivity: lastRow?.ts || null }
    } finally {
      tmpDb.close()
    }
  } catch {
    return { projects: 0, requests: 0, findings: 0, lastActivity: null }
  }
}

export function initDatabase(): void {
  if (sqlite) return

  const dbPath = getDbPath()

  const Database = (globalThis as any).__non_webpack_require__
    ? (globalThis as any).__non_webpack_require__('better-sqlite3')
    : require('better-sqlite3')

  sqlite = new Database(dbPath)
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')
  sqlite.pragma('busy_timeout = 5000')

  runMigrations()
}

export function db(): any {
  if (!sqlite) throw new Error('Database not initialized')
  return sqlite
}

export function closeDatabase(): void {
  if (sqlite) {
    sqlite.close()
    sqlite = null
  }
}

function runMigrations(): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      scope_include_patterns TEXT NOT NULL DEFAULT '[]',
      scope_exclude_patterns TEXT NOT NULL DEFAULT '[]',
      scope_include_hosts TEXT NOT NULL DEFAULT '[]',
      scope_exclude_hosts TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS http_transactions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      host TEXT NOT NULL,
      port INTEGER NOT NULL,
      method TEXT NOT NULL,
      url TEXT NOT NULL,
      path TEXT NOT NULL,
      scheme TEXT NOT NULL,
      request_headers TEXT NOT NULL DEFAULT '{}',
      request_body TEXT,
      request_content_type TEXT,
      response_status_code INTEGER,
      response_status_text TEXT,
      response_headers TEXT,
      response_body TEXT,
      response_content_type TEXT,
      response_length INTEGER,
      duration INTEGER,
      timestamp TEXT NOT NULL,
      source TEXT NOT NULL,
      notes TEXT,
      highlighted INTEGER NOT NULL DEFAULT 0,
      tags TEXT NOT NULL DEFAULT '[]'
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_project ON http_transactions(project_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_host ON http_transactions(host);
    CREATE INDEX IF NOT EXISTS idx_transactions_timestamp ON http_transactions(timestamp);
    CREATE INDEX IF NOT EXISTS idx_transactions_method ON http_transactions(method);
    CREATE INDEX IF NOT EXISTS idx_transactions_status ON http_transactions(response_status_code);

    CREATE TABLE IF NOT EXISTS findings (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      cwe TEXT,
      severity TEXT NOT NULL,
      cvss REAL,
      affected_url TEXT NOT NULL,
      method TEXT,
      parameter TEXT,
      description TEXT NOT NULL,
      technical_impact TEXT,
      evidence TEXT,
      reproduction_steps TEXT,
      remediation TEXT,
      confidence TEXT NOT NULL DEFAULT 'tentative',
      verification_state TEXT NOT NULL DEFAULT 'potential',
      transaction_id TEXT REFERENCES http_transactions(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_findings_project ON findings(project_id);
    CREATE INDEX IF NOT EXISTS idx_findings_severity ON findings(severity);

    CREATE TABLE IF NOT EXISTS repeater_tabs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      method TEXT NOT NULL,
      url TEXT NOT NULL,
      headers TEXT NOT NULL DEFAULT '{}',
      body TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS repeater_history (
      id TEXT PRIMARY KEY,
      tab_id TEXT NOT NULL REFERENCES repeater_tabs(id) ON DELETE CASCADE,
      request_method TEXT NOT NULL,
      request_url TEXT NOT NULL,
      request_headers TEXT NOT NULL,
      request_body TEXT,
      response_status_code INTEGER,
      response_status_text TEXT,
      response_headers TEXT,
      response_body TEXT,
      response_duration INTEGER,
      response_size INTEGER,
      error TEXT,
      sent_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS websocket_connections (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      started_at TEXT NOT NULL,
      ended_at TEXT
    );

    CREATE TABLE IF NOT EXISTS websocket_frames (
      id TEXT PRIMARY KEY,
      connection_id TEXT NOT NULL REFERENCES websocket_connections(id) ON DELETE CASCADE,
      direction TEXT NOT NULL,
      opcode INTEGER NOT NULL,
      payload TEXT,
      timestamp TEXT NOT NULL,
      modified INTEGER NOT NULL DEFAULT 0,
      original_payload TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_ws_frames_conn ON websocket_frames(connection_id);
    CREATE INDEX IF NOT EXISTS idx_ws_frames_ts ON websocket_frames(timestamp);
    CREATE INDEX IF NOT EXISTS idx_ws_conns_project ON websocket_connections(project_id);

    CREATE TABLE IF NOT EXISTS match_replace_rules (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      enabled INTEGER NOT NULL DEFAULT 1,
      rule_type TEXT NOT NULL DEFAULT 'request',
      match_target TEXT NOT NULL DEFAULT 'url',
      match_pattern TEXT NOT NULL DEFAULT '',
      replace_value TEXT NOT NULL DEFAULT '',
      is_regex INTEGER NOT NULL DEFAULT 0,
      comment TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_mr_rules_project ON match_replace_rules(project_id);

    CREATE TABLE IF NOT EXISTS collaborator_interactions (
      id TEXT PRIMARY KEY,
      token TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'http',
      remote_addr TEXT NOT NULL,
      request_data TEXT,
      timestamp TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_collab_token ON collaborator_interactions(token);
    CREATE INDEX IF NOT EXISTS idx_collab_ts ON collaborator_interactions(timestamp);
  `)
}
