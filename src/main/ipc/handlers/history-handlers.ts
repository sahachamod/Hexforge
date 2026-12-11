import { ipcMain } from 'electron'
import { db } from '../../database'

interface ListParams {
  projectId: string
  page?: number
  pageSize?: number
  sortBy?: string
  sortDir?: 'asc' | 'desc'
  filterHost?: string
  filterMethod?: string
  filterStatus?: number
  filterSource?: string
}

interface TransactionRow {
  id: string
  project_id: string
  host: string
  port: number
  method: string
  url: string
  path: string
  scheme: string
  request_headers: string
  request_body: string | null
  request_content_type: string | null
  response_status_code: number | null
  response_status_text: string | null
  response_headers: string | null
  response_body: string | null
  response_content_type: string | null
  response_length: number | null
  duration: number | null
  timestamp: string
  source: string
  notes: string | null
  highlighted: number
  tags: string
}

function rowToTransaction(row: TransactionRow) {
  return {
    id: row.id,
    projectId: row.project_id,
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
    responseHeaders: row.response_headers ? safeJsonParse(row.response_headers, {}) : null,
    responseBody: row.response_body,
    responseContentType: row.response_content_type,
    responseLength: row.response_length,
    duration: row.duration,
    timestamp: row.timestamp,
    source: row.source,
    notes: row.notes,
    highlighted: row.highlighted === 1,
    tags: safeJsonParse(row.tags, [])
  }
}

function safeJsonParse(str: string, fallback: unknown) {
  try {
    return JSON.parse(str)
  } catch {
    return fallback
  }
}

const ALLOWED_SORT_COLUMNS = new Set([
  'id', 'host', 'method', 'url', 'path', 'response_status_code',
  'response_content_type', 'response_length', 'duration', 'timestamp', 'source'
])

export function registerHistoryHandlers(): void {
  ipcMain.handle('history:list', async (_event, params: ListParams) => {
    try {
      if (!params || !params.projectId) {
        return { success: false, error: 'projectId is required' }
      }

      const page = params.page || 1
      const pageSize = Math.min(params.pageSize || 100, 1000)
      const offset = (page - 1) * pageSize

      let sortCol = 'timestamp'
      if (params.sortBy && ALLOWED_SORT_COLUMNS.has(params.sortBy)) {
        sortCol = params.sortBy
      }
      const sortDir = params.sortDir === 'asc' ? 'ASC' : 'DESC'

      const conditions: string[] = ['project_id = ?']
      const condParams: unknown[] = [params.projectId]

      if (params.filterHost) {
        conditions.push('host LIKE ?')
        condParams.push(`%${params.filterHost}%`)
      }
      if (params.filterMethod) {
        conditions.push('method = ?')
        condParams.push(params.filterMethod)
      }
      if (params.filterStatus != null) {
        conditions.push('response_status_code = ?')
        condParams.push(params.filterStatus)
      }
      if (params.filterSource) {
        conditions.push('source = ?')
        condParams.push(params.filterSource)
      }

      const where = conditions.join(' AND ')

      const countRow = db()
        .prepare(`SELECT COUNT(*) as total FROM http_transactions WHERE ${where}`)
        .get(...condParams) as { total: number }

      const rows = db()
        .prepare(`SELECT * FROM http_transactions WHERE ${where} ORDER BY ${sortCol} ${sortDir} LIMIT ? OFFSET ?`)
        .all(...condParams, pageSize, offset) as TransactionRow[]

      return {
        success: true,
        data: {
          items: rows.map(rowToTransaction),
          total: countRow.total,
          page,
          pageSize,
          totalPages: Math.ceil(countRow.total / pageSize)
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { success: false, error: message }
    }
  })

  ipcMain.handle('history:get', async (_event, id: string) => {
    try {
      if (!id) return { success: false, error: 'id is required' }
      const row = db()
        .prepare('SELECT * FROM http_transactions WHERE id = ?')
        .get(id) as TransactionRow | undefined

      if (!row) return { success: false, error: 'Transaction not found' }
      return { success: true, data: rowToTransaction(row) }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { success: false, error: message }
    }
  })

  ipcMain.handle('history:delete', async (_event, id: string) => {
    try {
      if (!id) return { success: false, error: 'id is required' }
      const result = db()
        .prepare('DELETE FROM http_transactions WHERE id = ?')
        .run(id)
      return { success: true, data: result.changes > 0 }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { success: false, error: message }
    }
  })

  ipcMain.handle('history:clear', async (_event, projectId?: string) => {
    try {
      if (projectId) {
        db().prepare('DELETE FROM http_transactions WHERE project_id = ?').run(projectId)
      } else {
        db().prepare('DELETE FROM http_transactions').run()
      }
      return { success: true, data: undefined }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { success: false, error: message }
    }
  })

  ipcMain.handle('history:search', async (_event, query: string, projectId?: string) => {
    try {
      if (!query) return { success: true, data: [] }

      const like = `%${query}%`
      let sql = `SELECT * FROM http_transactions WHERE (host LIKE ? OR url LIKE ? OR path LIKE ? OR request_body LIKE ? OR response_body LIKE ?)`
      const params: unknown[] = [like, like, like, like, like]

      if (projectId) {
        sql += ' AND project_id = ?'
        params.push(projectId)
      }

      sql += ' ORDER BY timestamp DESC LIMIT 200'

      const rows = db().prepare(sql).all(...params) as TransactionRow[]
      return { success: true, data: rows.map(rowToTransaction) }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { success: false, error: message }
    }
  })

  ipcMain.handle('history:export', async (_event, params: { projectId: string; format?: string }) => {
    try {
      if (!params?.projectId) return { success: false, error: 'projectId required' }

      const rows = db()
        .prepare('SELECT * FROM http_transactions WHERE project_id = ? ORDER BY timestamp ASC')
        .all(params.projectId) as TransactionRow[]

      const items = rows.map(rowToTransaction)
      return { success: true, data: items }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { success: false, error: message }
    }
  })
}
