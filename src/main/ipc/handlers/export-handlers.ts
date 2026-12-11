import { ipcMain } from 'electron'
import { db } from '../../database'

interface ExportFilters {
  projectId?: string
  host?: string
  dateFrom?: string
  dateTo?: string
  method?: string
  statusCode?: number
}

function buildWhereClause(filters: ExportFilters, table: 'http_transactions' | 'findings'): { where: string; params: unknown[] } {
  const conditions: string[] = []
  const params: unknown[] = []

  if (filters.projectId) {
    conditions.push('project_id = ?')
    params.push(filters.projectId)
  }
  if (table === 'http_transactions') {
    if (filters.host) {
      conditions.push('host LIKE ?')
      params.push(`%${filters.host}%`)
    }
    if (filters.method) {
      conditions.push('method = ?')
      params.push(filters.method)
    }
    if (filters.statusCode != null) {
      conditions.push('response_status_code = ?')
      params.push(filters.statusCode)
    }
    if (filters.dateFrom) {
      conditions.push('timestamp >= ?')
      params.push(filters.dateFrom)
    }
    if (filters.dateTo) {
      conditions.push('timestamp <= ?')
      params.push(filters.dateTo)
    }
  } else {
    if (filters.dateFrom) {
      conditions.push('created_at >= ?')
      params.push(filters.dateFrom)
    }
    if (filters.dateTo) {
      conditions.push('created_at <= ?')
      params.push(filters.dateTo)
    }
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
  return { where, params }
}

function escapeCSV(val: unknown): string {
  if (val == null) return ''
  const s = String(val)
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function safeJsonParse(str: string | null, fallback: unknown): unknown {
  if (!str) return fallback
  try { return JSON.parse(str) } catch { return fallback }
}

export function registerExportHandlers(): void {
  ipcMain.handle('export:history-har', async (_event, filters: ExportFilters = {}) => {
    try {
      const { where, params } = buildWhereClause(filters, 'http_transactions')
      const rows = db().prepare(`SELECT * FROM http_transactions ${where} ORDER BY timestamp ASC`).all(...params) as any[]

      const entries = rows.map((row: any) => {
        const reqHeaders = safeJsonParse(row.request_headers, {}) as Record<string, string>
        const resHeaders = safeJsonParse(row.response_headers, {}) as Record<string, string>

        return {
          startedDateTime: row.timestamp,
          time: row.duration || 0,
          request: {
            method: row.method,
            url: row.url,
            httpVersion: 'HTTP/1.1',
            cookies: [],
            headers: Object.entries(reqHeaders).map(([name, value]) => ({ name, value: String(value) })),
            queryString: parseQueryString(row.url),
            postData: row.request_body ? { mimeType: row.request_content_type || 'application/octet-stream', text: row.request_body } : undefined,
            headersSize: -1,
            bodySize: row.request_body ? Buffer.byteLength(row.request_body) : 0
          },
          response: {
            status: row.response_status_code || 0,
            statusText: row.response_status_text || '',
            httpVersion: 'HTTP/1.1',
            cookies: [],
            headers: Object.entries(resHeaders).map(([name, value]) => ({ name, value: String(value) })),
            content: {
              size: row.response_length || 0,
              mimeType: row.response_content_type || 'application/octet-stream',
              text: row.response_body || ''
            },
            redirectURL: resHeaders['location'] || '',
            headersSize: -1,
            bodySize: row.response_length || 0
          },
          cache: {},
          timings: { send: 0, wait: row.duration || 0, receive: 0 },
          comment: row.notes || ''
        }
      })

      const har = {
        log: {
          version: '1.2',
          creator: { name: 'HexForge', version: '33.2.0' },
          entries
        }
      }

      return { success: true, data: JSON.stringify(har, null, 2) }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('export:history-json', async (_event, filters: ExportFilters = {}) => {
    try {
      const { where, params } = buildWhereClause(filters, 'http_transactions')
      const rows = db().prepare(`SELECT * FROM http_transactions ${where} ORDER BY timestamp ASC`).all(...params) as any[]

      const items = rows.map((row: any) => ({
        id: row.id,
        host: row.host,
        port: row.port,
        method: row.method,
        url: row.url,
        path: row.path,
        scheme: row.scheme,
        requestHeaders: safeJsonParse(row.request_headers, {}),
        requestBody: row.request_body,
        requestContentType: row.request_content_type,
        responseStatusCode: row.response_status_code,
        responseStatusText: row.response_status_text,
        responseHeaders: safeJsonParse(row.response_headers, {}),
        responseBody: row.response_body,
        responseContentType: row.response_content_type,
        responseLength: row.response_length,
        duration: row.duration,
        timestamp: row.timestamp,
        source: row.source,
        notes: row.notes,
        tags: safeJsonParse(row.tags, [])
      }))

      return { success: true, data: JSON.stringify(items, null, 2) }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('export:history-csv', async (_event, filters: ExportFilters = {}) => {
    try {
      const { where, params } = buildWhereClause(filters, 'http_transactions')
      const rows = db().prepare(`SELECT * FROM http_transactions ${where} ORDER BY timestamp ASC`).all(...params) as any[]

      const header = 'Method,URL,Status,Content-Type,Length,Duration(ms),Timestamp,Host,Source'
      const lines = rows.map((row: any) =>
        [row.method, row.url, row.response_status_code, row.response_content_type, row.response_length, row.duration, row.timestamp, row.host, row.source]
          .map(escapeCSV).join(',')
      )

      return { success: true, data: [header, ...lines].join('\n') }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('export:findings-json', async (_event, filters: ExportFilters = {}) => {
    try {
      const { where, params } = buildWhereClause(filters, 'findings')
      const rows = db().prepare(`SELECT * FROM findings ${where} ORDER BY CASE severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 WHEN 'low' THEN 4 ELSE 5 END, created_at DESC`).all(...params) as any[]

      const items = rows.map((row: any) => ({
        id: row.id,
        projectId: row.project_id,
        title: row.title,
        category: row.category,
        cwe: row.cwe,
        severity: row.severity,
        cvss: row.cvss,
        affectedUrl: row.affected_url,
        method: row.method,
        parameter: row.parameter,
        description: row.description,
        technicalImpact: row.technical_impact,
        evidence: row.evidence,
        reproductionSteps: row.reproduction_steps,
        remediation: row.remediation,
        confidence: row.confidence,
        verificationState: row.verification_state,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }))

      return { success: true, data: JSON.stringify(items, null, 2) }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('export:findings-csv', async (_event, filters: ExportFilters = {}) => {
    try {
      const { where, params } = buildWhereClause(filters, 'findings')
      const rows = db().prepare(`SELECT * FROM findings ${where} ORDER BY CASE severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 WHEN 'low' THEN 4 ELSE 5 END, created_at DESC`).all(...params) as any[]

      const header = 'Title,Severity,Category,CWE,CVSS,Affected URL,Method,Parameter,Confidence,State,Description,Remediation,Created'
      const lines = rows.map((row: any) =>
        [row.title, row.severity, row.category, row.cwe, row.cvss, row.affected_url, row.method, row.parameter, row.confidence, row.verification_state, row.description, row.remediation, row.created_at]
          .map(escapeCSV).join(',')
      )

      return { success: true, data: [header, ...lines].join('\n') }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })
}

function parseQueryString(url: string): Array<{ name: string; value: string }> {
  try {
    const parsed = new URL(url)
    const result: Array<{ name: string; value: string }> = []
    parsed.searchParams.forEach((value, name) => result.push({ name, value }))
    return result
  } catch {
    return []
  }
}
