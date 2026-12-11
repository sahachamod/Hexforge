import { db } from '../database'
import { DEFAULT_SETTINGS, type AppSettings } from '../../shared/types/models'

export function getSetting<K extends keyof AppSettings>(key: K): AppSettings[K] {
  const row = db().prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
  if (!row) return DEFAULT_SETTINGS[key]
  try {
    return JSON.parse(row.value)
  } catch {
    return DEFAULT_SETTINGS[key]
  }
}

export function setSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]): void {
  const now = new Date().toISOString()
  const serialized = JSON.stringify(value)

  db().prepare(`
    INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(key, serialized, now)
}

export function getAllSettings(): AppSettings {
  const result = { ...DEFAULT_SETTINGS }
  const rows = db().prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]

  for (const row of rows) {
    try {
      ;(result as Record<string, unknown>)[row.key] = JSON.parse(row.value)
    } catch {
      // keep default
    }
  }

  return result
}
