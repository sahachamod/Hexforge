import { ipcMain, BrowserWindow, dialog } from 'electron'
import { IpcChannels } from '../../../shared/types/ipc'
import type { IpcResponse } from '../../../shared/types/ipc'
import { ProxyEngine, type TransactionRecord } from '../../engines/proxy-engine'
import * as certManager from '../../engines/cert-manager'
import { db } from '../../database'
import { randomUUID } from 'crypto'

let proxyEngine: ProxyEngine | null = null

function getActiveProjectId(): string | null {
  const row = db().prepare('SELECT id FROM projects WHERE is_active = 1').get() as { id: string } | undefined
  return row?.id || null
}

function isInScope(host: string): boolean {
  const projectId = getActiveProjectId()
  if (!projectId) return true
  try {
    const row = db().prepare('SELECT scope_include_hosts, scope_exclude_hosts FROM projects WHERE id = ?').get(projectId) as any
    if (!row) return true
    const includeHosts: string[] = JSON.parse(row.scope_include_hosts || '[]')
    const excludeHosts: string[] = JSON.parse(row.scope_exclude_hosts || '[]')
    if (excludeHosts.length > 0 && excludeHosts.some(h => host === h || host.endsWith('.' + h))) {
      return false
    }
    if (includeHosts.length > 0) {
      return includeHosts.some(h => host === h || host.endsWith('.' + h))
    }
    return true
  } catch {
    return true
  }
}

function saveTransaction(tx: TransactionRecord, projectId: string): void {
  try {
    db().prepare(`
      INSERT INTO http_transactions (
        id, project_id, host, port, method, url, path, scheme,
        request_headers, request_body, request_content_type,
        response_status_code, response_status_text,
        response_headers, response_body, response_content_type,
        response_length, duration, timestamp, source, notes, highlighted, tags
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, '[]')
    `).run(
      tx.id, projectId, tx.host, tx.port, tx.method, tx.url, tx.path, tx.scheme,
      JSON.stringify(tx.requestHeaders), tx.requestBody, tx.requestContentType,
      tx.responseStatusCode, tx.responseStatusText,
      tx.responseHeaders ? JSON.stringify(tx.responseHeaders) : null,
      tx.responseBody, tx.responseContentType,
      tx.responseLength, tx.duration, tx.timestamp, tx.source
    )
  } catch (err) {
    console.error('[Proxy] Failed to save transaction:', err)
  }
}

export function registerProxyHandlers(mainWindow: BrowserWindow): void {
  // ── Start proxy ──────────────────────────────────────────────────
  ipcMain.handle(IpcChannels.PROXY_START, async (_event, config?: any): Promise<IpcResponse> => {
    try {
      if (proxyEngine) {
        return { success: true, data: proxyEngine.getStatus() }
      }

      certManager.ensureCA()

      proxyEngine = new ProxyEngine(config || undefined)

      proxyEngine.on('transaction', (tx: TransactionRecord) => {
        if (!isInScope(tx.host)) return

        const projectId = getActiveProjectId()
        if (projectId) {
          saveTransaction(tx, projectId)
        }

        // Notify renderer
        try {
          mainWindow.webContents.send(IpcChannels.EVENT_PROXY_REQUEST, {
            id: tx.id,
            host: tx.host,
            method: tx.method,
            url: tx.url,
            path: tx.path,
            scheme: tx.scheme,
            statusCode: tx.responseStatusCode,
            duration: tx.duration,
            responseLength: tx.responseLength,
            timestamp: tx.timestamp
          })
        } catch { /* window may be closed */ }
      })

      proxyEngine.on('intercepted', (item: any) => {
        try {
          mainWindow.webContents.send(IpcChannels.EVENT_INTERCEPTED_REQUEST, item)
        } catch { /* window may be closed */ }
      })

      proxyEngine.on('error', (err: Error) => {
        console.error('[Proxy Error]', err.message)
      })

      await proxyEngine.start()
      return { success: true, data: proxyEngine.getStatus() }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  // ── Stop proxy ───────────────────────────────────────────────────
  ipcMain.handle(IpcChannels.PROXY_STOP, async (): Promise<IpcResponse> => {
    try {
      if (!proxyEngine) {
        return { success: true }
      }
      await proxyEngine.stop()
      proxyEngine = null
      return { success: true }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  // ── Proxy status ─────────────────────────────────────────────────
  ipcMain.handle(IpcChannels.PROXY_STATUS, async (): Promise<IpcResponse> => {
    if (!proxyEngine) {
      return {
        success: true,
        data: {
          running: false,
          address: '127.0.0.1',
          port: 8080,
          interceptEnabled: false,
          totalRequests: 0,
          interceptedCount: 0
        }
      }
    }
    return { success: true, data: proxyEngine.getStatus() }
  })

  // ── Toggle intercept ─────────────────────────────────────────────
  ipcMain.handle(IpcChannels.PROXY_TOGGLE_INTERCEPT, async (_event, enabled: boolean): Promise<IpcResponse> => {
    if (!proxyEngine) {
      return { success: false, error: 'Proxy not running' }
    }
    proxyEngine.setInterceptEnabled(enabled)
    return { success: true, data: proxyEngine.getStatus() }
  })

  // ── Forward intercepted request ──────────────────────────────────
  ipcMain.handle(IpcChannels.PROXY_FORWARD_REQUEST, async (_event, id: string, modified?: any): Promise<IpcResponse> => {
    if (!proxyEngine) {
      return { success: false, error: 'Proxy not running' }
    }
    const result = proxyEngine.forwardRequest(id, modified || undefined)
    return { success: result, error: result ? undefined : 'Request not found in intercept queue' }
  })

  // ── Drop intercepted request ─────────────────────────────────────
  ipcMain.handle(IpcChannels.PROXY_DROP_REQUEST, async (_event, id: string): Promise<IpcResponse> => {
    if (!proxyEngine) {
      return { success: false, error: 'Proxy not running' }
    }
    const result = proxyEngine.dropRequest(id)
    return { success: result, error: result ? undefined : 'Request not found in intercept queue' }
  })

  // ── Get intercept queue ───────────────────────────────────────────
  ipcMain.handle(IpcChannels.PROXY_GET_INTERCEPT_QUEUE, async (): Promise<IpcResponse> => {
    if (!proxyEngine) {
      return { success: true, data: [] }
    }
    return { success: true, data: proxyEngine.getInterceptQueue() }
  })

  // ── Certificate handlers ─────────────────────────────────────────
  ipcMain.handle(IpcChannels.CERT_STATUS, async (): Promise<IpcResponse> => {
    try {
      return { success: true, data: certManager.getCAInfo() }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(IpcChannels.CERT_GENERATE_CA, async (): Promise<IpcResponse> => {
    try {
      certManager.generateCA()
      return { success: true, data: certManager.getCAInfo() }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(IpcChannels.CERT_EXPORT, async (_event, destPath?: string): Promise<IpcResponse> => {
    try {
      let exportPath = destPath
      if (!exportPath) {
        const result = await dialog.showSaveDialog({
          title: 'Export HexForge CA Certificate',
          defaultPath: 'omega-ca.pem',
          filters: [{ name: 'PEM Certificate', extensions: ['pem', 'crt'] }]
        })
        if (result.canceled || !result.filePath) {
          return { success: false, error: 'Export cancelled' }
        }
        exportPath = result.filePath
      }
      certManager.exportCA(exportPath)
      return { success: true, data: { path: exportPath } }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(IpcChannels.CERT_REMOVE, async (): Promise<IpcResponse> => {
    try {
      certManager.removeCA()
      return { success: true, data: certManager.getCAInfo() }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(IpcChannels.CERT_TRUST, async (): Promise<IpcResponse> => {
    try {
      if (!certManager.isCAGenerated()) {
        return { success: false, error: 'CA not generated' }
      }
      const caPath = certManager.getCACertPath()
      const { execSync } = require('child_process')
      const platform = process.platform
      try {
        if (platform === 'linux') {
          execSync(`sudo cp "${caPath}" /usr/local/share/ca-certificates/omega-ca.crt && sudo update-ca-certificates`, { timeout: 15000 })
        } else if (platform === 'darwin') {
          execSync(`sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain "${caPath}"`, { timeout: 15000 })
        } else if (platform === 'win32') {
          execSync(`certutil -addstore -user "Root" "${caPath}"`, { timeout: 15000 })
        }
        return { success: true, data: { trusted: true, platform } }
      } catch (e: any) {
        return { success: false, error: `Failed to add CA to system trust store. Manual command:\n${platform === 'linux' ? `sudo cp "${caPath}" /usr/local/share/ca-certificates/omega-ca.crt && sudo update-ca-certificates` : platform === 'darwin' ? `sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain "${caPath}"` : `certutil -addstore -user "Root" "${caPath}"`}` }
      }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  // ── HTTP History handlers ────────────────────────────────────────
  ipcMain.handle(IpcChannels.HISTORY_LIST, async (_event, params?: any): Promise<IpcResponse> => {
    try {
      const projectId = getActiveProjectId()
      if (!projectId) return { success: true, data: [] }

      const limit = params?.limit || 500
      const offset = params?.offset || 0
      const search = params?.search || ''

      let query = 'SELECT * FROM http_transactions WHERE project_id = ?'
      const queryParams: any[] = [projectId]

      if (search) {
        query += ' AND (url LIKE ? OR host LIKE ? OR method LIKE ?)'
        const searchPattern = `%${search}%`
        queryParams.push(searchPattern, searchPattern, searchPattern)
      }

      query += ' ORDER BY timestamp DESC LIMIT ? OFFSET ?'
      queryParams.push(limit, offset)

      const rows = db().prepare(query).all(...queryParams)

      const transactions = rows.map((row: any) => ({
        id: row.id,
        projectId: row.project_id,
        host: row.host,
        port: row.port,
        method: row.method,
        url: row.url,
        path: row.path,
        scheme: row.scheme,
        requestHeaders: JSON.parse(row.request_headers || '{}'),
        requestBody: row.request_body,
        requestContentType: row.request_content_type,
        responseStatusCode: row.response_status_code,
        responseStatusText: row.response_status_text,
        responseHeaders: row.response_headers ? JSON.parse(row.response_headers) : null,
        responseBody: row.response_body,
        responseContentType: row.response_content_type,
        responseLength: row.response_length,
        duration: row.duration,
        timestamp: row.timestamp,
        source: row.source,
        notes: row.notes,
        highlighted: row.highlighted === 1,
        tags: JSON.parse(row.tags || '[]')
      }))

      return { success: true, data: transactions }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(IpcChannels.HISTORY_GET, async (_event, id: string): Promise<IpcResponse> => {
    try {
      const row = db().prepare('SELECT * FROM http_transactions WHERE id = ?').get(id) as any
      if (!row) return { success: false, error: 'Transaction not found' }

      return {
        success: true,
        data: {
          ...row,
          requestHeaders: JSON.parse(row.request_headers || '{}'),
          responseHeaders: row.response_headers ? JSON.parse(row.response_headers) : null,
          highlighted: row.highlighted === 1,
          tags: JSON.parse(row.tags || '[]')
        }
      }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(IpcChannels.HISTORY_DELETE, async (_event, id: string): Promise<IpcResponse> => {
    try {
      const result = db().prepare('DELETE FROM http_transactions WHERE id = ?').run(id)
      return { success: true, data: result.changes > 0 }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(IpcChannels.HISTORY_CLEAR, async (): Promise<IpcResponse> => {
    try {
      const projectId = getActiveProjectId()
      if (!projectId) return { success: true }
      db().prepare('DELETE FROM http_transactions WHERE project_id = ?').run(projectId)
      return { success: true }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(IpcChannels.HISTORY_SEARCH, async (_event, query: string): Promise<IpcResponse> => {
    try {
      const projectId = getActiveProjectId()
      if (!projectId) return { success: true, data: [] }

      const pattern = `%${query}%`
      const rows = db().prepare(`
        SELECT * FROM http_transactions
        WHERE project_id = ? AND (url LIKE ? OR host LIKE ? OR request_body LIKE ? OR response_body LIKE ?)
        ORDER BY timestamp DESC LIMIT 200
      `).all(projectId, pattern, pattern, pattern, pattern)

      const transactions = rows.map((row: any) => ({
        id: row.id,
        projectId: row.project_id,
        host: row.host,
        port: row.port,
        method: row.method,
        url: row.url,
        path: row.path,
        scheme: row.scheme,
        requestHeaders: JSON.parse(row.request_headers || '{}'),
        requestBody: row.request_body,
        requestContentType: row.request_content_type,
        responseStatusCode: row.response_status_code,
        responseStatusText: row.response_status_text,
        responseHeaders: row.response_headers ? JSON.parse(row.response_headers) : null,
        responseBody: row.response_body,
        responseContentType: row.response_content_type,
        responseLength: row.response_length,
        duration: row.duration,
        timestamp: row.timestamp,
        source: row.source,
        notes: row.notes,
        highlighted: row.highlighted === 1,
        tags: JSON.parse(row.tags || '[]')
      }))

      return { success: true, data: transactions }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle(IpcChannels.HISTORY_EXPORT, async (_event, params?: any): Promise<IpcResponse> => {
    try {
      const projectId = params?.projectId || getActiveProjectId()
      if (!projectId) return { success: true, data: [] }

      const rows = db().prepare(
        'SELECT * FROM http_transactions WHERE project_id = ? ORDER BY timestamp ASC'
      ).all(projectId)

      const transactions = rows.map((row: any) => ({
        id: row.id,
        host: row.host,
        port: row.port,
        method: row.method,
        url: row.url,
        path: row.path,
        scheme: row.scheme,
        requestHeaders: JSON.parse(row.request_headers || '{}'),
        requestBody: row.request_body,
        responseStatusCode: row.response_status_code,
        responseHeaders: row.response_headers ? JSON.parse(row.response_headers) : null,
        responseBody: row.response_body,
        responseLength: row.response_length,
        duration: row.duration,
        timestamp: row.timestamp,
        source: row.source
      }))

      return { success: true, data: transactions }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  })
}

export function getProxyEngine(): ProxyEngine | null {
  return proxyEngine
}
