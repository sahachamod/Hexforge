import { ipcMain } from 'electron'
import { randomUUID } from 'crypto'
import { db } from '../database'

export interface MatchReplaceRule {
  id: string
  projectId: string
  enabled: number
  ruleType: 'request' | 'response'
  matchTarget: 'url' | 'header' | 'body' | 'status' | 'method'
  matchPattern: string
  replaceValue: string
  isRegex: number
  comment: string
  sortOrder: number
}

function getActiveProjectId(): string | null {
  const row = db().prepare('SELECT id FROM projects WHERE is_active = 1 LIMIT 1').get() as any
  return row?.id ?? null
}

function loadEnabledRules(type: 'request' | 'response'): MatchReplaceRule[] {
  const projectId = getActiveProjectId()
  if (!projectId) return []
  return db().prepare(
    'SELECT * FROM match_replace_rules WHERE project_id = ? AND rule_type = ? AND enabled = 1 ORDER BY sort_order ASC'
  ).all(projectId, type) as MatchReplaceRule[]
}

function applyRule(rule: MatchReplaceRule, value: string): string {
  if (rule.isRegex) {
    try {
      const regex = new RegExp(rule.matchPattern, 'g')
      return value.replace(regex, rule.replaceValue)
    } catch {
      return value
    }
  }
  let result = value
  while (result.includes(rule.matchPattern)) {
    result = result.replace(rule.matchPattern, rule.replaceValue)
  }
  return result
}

export interface RequestData {
  method: string
  url: string
  headers: Record<string, string>
  body: string | null
}

export interface ResponseData {
  statusCode: number
  statusText: string
  headers: Record<string, string>
  body: string | null
}

export function applyMatchReplaceRulesRequest(data: RequestData): RequestData {
  const rules = loadEnabledRules('request')
  if (rules.length === 0) return data

  let { method, url, headers, body } = data
  const result = { method, url, headers: { ...headers }, body }

  for (const rule of rules) {
    switch (rule.matchTarget) {
      case 'url':
        result.url = applyRule(rule, result.url)
        break
      case 'method':
        result.method = applyRule(rule, result.method)
        break
      case 'header': {
        const newHeaders: Record<string, string> = {}
        for (const [k, v] of Object.entries(result.headers)) {
          const headerLine = `${k}: ${v}`
          const modified = applyRule(rule, headerLine)
          const colonIdx = modified.indexOf(':')
          if (colonIdx > 0) {
            newHeaders[modified.substring(0, colonIdx).trim()] = modified.substring(colonIdx + 1).trim()
          }
        }
        result.headers = newHeaders
        break
      }
      case 'body':
        if (result.body) {
          result.body = applyRule(rule, result.body)
        }
        break
    }
  }

  return result
}

export function applyMatchReplaceRulesResponse(data: ResponseData): ResponseData {
  const rules = loadEnabledRules('response')
  if (rules.length === 0) return data

  let { statusCode, statusText, headers, body } = data
  const result = { statusCode, statusText, headers: { ...headers }, body }

  for (const rule of rules) {
    switch (rule.matchTarget) {
      case 'status': {
        const statusStr = applyRule(rule, String(result.statusCode))
        const parsed = parseInt(statusStr)
        if (!isNaN(parsed)) result.statusCode = parsed
        break
      }
      case 'header': {
        const newHeaders: Record<string, string> = {}
        for (const [k, v] of Object.entries(result.headers)) {
          const headerLine = `${k}: ${v}`
          const modified = applyRule(rule, headerLine)
          const colonIdx = modified.indexOf(':')
          if (colonIdx > 0) {
            newHeaders[modified.substring(0, colonIdx).trim()] = modified.substring(colonIdx + 1).trim()
          }
        }
        result.headers = newHeaders
        break
      }
      case 'body':
        if (result.body) {
          result.body = applyRule(rule, result.body)
        }
        break
    }
  }

  return result
}

export function registerMatchReplaceHandlers(): void {
  ipcMain.handle('match-replace:list', async () => {
    try {
      const projectId = getActiveProjectId()
      if (!projectId) return { success: false, error: 'No active project' }
      const rows = db().prepare('SELECT * FROM match_replace_rules WHERE project_id = ? ORDER BY sort_order ASC').all(projectId)
      return { success: true, data: rows }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('match-replace:create', async (_e, rule: Partial<MatchReplaceRule>) => {
    try {
      const projectId = getActiveProjectId()
      if (!projectId) return { success: false, error: 'No active project' }

      const maxOrder = db().prepare('SELECT MAX(sort_order) as m FROM match_replace_rules WHERE project_id = ?').get(projectId) as any
      const id = randomUUID()
      db().prepare(`
        INSERT INTO match_replace_rules (id, project_id, enabled, rule_type, match_target, match_pattern, replace_value, is_regex, comment, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        projectId,
        rule.enabled ?? 1,
        rule.ruleType || 'request',
        rule.matchTarget || 'url',
        rule.matchPattern || '',
        rule.replaceValue || '',
        rule.isRegex ?? 0,
        rule.comment || '',
        (maxOrder?.m ?? -1) + 1,
      )
      const created = db().prepare('SELECT * FROM match_replace_rules WHERE id = ?').get(id)
      return { success: true, data: created }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('match-replace:update', async (_e, id: string, updates: Partial<MatchReplaceRule>) => {
    try {
      const fields: string[] = []
      const values: any[] = []

      const allowed = ['enabled', 'rule_type', 'match_target', 'match_pattern', 'replace_value', 'is_regex', 'comment', 'sort_order'] as const
      const mapping: Record<string, string> = {
        enabled: 'enabled', ruleType: 'rule_type', matchTarget: 'match_target',
        matchPattern: 'match_pattern', replaceValue: 'replace_value', isRegex: 'is_regex',
        comment: 'comment', sortOrder: 'sort_order',
      }

      for (const [camel, snake] of Object.entries(mapping)) {
        if ((updates as any)[camel] !== undefined) {
          fields.push(`${snake} = ?`)
          values.push((updates as any)[camel])
        }
      }

      if (fields.length === 0) return { success: false, error: 'No fields to update' }

      values.push(id)
      db().prepare(`UPDATE match_replace_rules SET ${fields.join(', ')} WHERE id = ?`).run(...values)
      const updated = db().prepare('SELECT * FROM match_replace_rules WHERE id = ?').get(id)
      return { success: true, data: updated }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('match-replace:delete', async (_e, id: string) => {
    try {
      db().prepare('DELETE FROM match_replace_rules WHERE id = ?').run(id)
      return { success: true }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('match-replace:toggle', async (_e, id: string, enabled: boolean) => {
    try {
      db().prepare('UPDATE match_replace_rules SET enabled = ? WHERE id = ?').run(enabled ? 1 : 0, id)
      return { success: true }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('match-replace:reorder', async (_e, orderedIds: string[]) => {
    try {
      const stmt = db().prepare('UPDATE match_replace_rules SET sort_order = ? WHERE id = ?')
      const tx = db().transaction(() => {
        orderedIds.forEach((id, idx) => stmt.run(idx, id))
      })
      tx()
      return { success: true }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('match-replace:test', async (_e, pattern: string, isRegex: boolean, input: string, replaceValue: string) => {
    try {
      let result: string
      if (isRegex) {
        const regex = new RegExp(pattern, 'g')
        result = input.replace(regex, replaceValue)
      } else {
        result = input.split(pattern).join(replaceValue)
      }
      return { success: true, data: { input, output: result, changed: result !== input } }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })
}
