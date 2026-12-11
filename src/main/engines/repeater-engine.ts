import { randomUUID } from 'crypto'
import { db } from '../database'
import {
  sendHttpRequest,
  parseRawRequest,
  parseHeaderString,
  type HttpRequest,
  type HttpResponse,
  type HttpClientOptions
} from './http-client'

export interface RepeaterSendConfig {
  method: string
  url: string
  headers: string | Record<string, string>
  body: string | null
  timeout?: number
  followRedirects?: boolean
}

export interface RepeaterResult {
  statusCode: number
  statusText: string
  headers: string
  body: string
  duration: number
  size: number
}

const activeRequests = new Map<string, AbortController>()

export async function sendRequest(config: RepeaterSendConfig): Promise<RepeaterResult> {
  const requestId = randomUUID()
  const controller = new AbortController()
  activeRequests.set(requestId, controller)

  try {
    const headers = typeof config.headers === 'string'
      ? parseHeaderString(config.headers)
      : (config.headers || {})
    const request: HttpRequest = {
      method: config.method,
      url: config.url,
      headers,
      body: config.body || null
    }

    const options: HttpClientOptions = {
      timeout: config.timeout || 30000,
      followRedirects: config.followRedirects ?? false,
      rejectUnauthorized: false,
      signal: controller.signal
    }

    const response: HttpResponse = await sendHttpRequest(request, options)

    const headerStr = Object.entries(response.headers)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\r\n')

    return {
      statusCode: response.statusCode,
      statusText: response.statusText,
      headers: headerStr,
      body: response.body,
      duration: Math.round(response.duration),
      size: response.size
    }
  } finally {
    activeRequests.delete(requestId)
  }
}

export function cancelRequest(id: string): boolean {
  const controller = activeRequests.get(id)
  if (controller) {
    controller.abort()
    activeRequests.delete(id)
    return true
  }
  return false
}

export function cancelAll(): void {
  for (const [id, controller] of activeRequests) {
    controller.abort()
  }
  activeRequests.clear()
}

export function saveRepeaterTab(
  projectId: string,
  tab: { id?: string; name: string; method: string; url: string; headers: string; body: string | null; sortOrder?: number }
): string {
  const now = new Date().toISOString()
  const id = tab.id || randomUUID()

  const existing = db()
    .prepare('SELECT id FROM repeater_tabs WHERE id = ?')
    .get(id) as { id: string } | undefined

  if (existing) {
    db().prepare(`
      UPDATE repeater_tabs SET name = ?, method = ?, url = ?, headers = ?, body = ?, sort_order = ?, updated_at = ?
      WHERE id = ?
    `).run(tab.name, tab.method, tab.url, tab.headers, tab.body || null, tab.sortOrder || 0, now, id)
  } else {
    db().prepare(`
      INSERT INTO repeater_tabs (id, project_id, name, method, url, headers, body, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, projectId, tab.name, tab.method, tab.url, tab.headers, tab.body || null, tab.sortOrder || 0, now, now)
  }
  return id
}

export function loadRepeaterTabs(projectId: string): Array<{
  id: string; name: string; method: string; url: string; headers: string; body: string | null; sortOrder: number
}> {
  const rows = db()
    .prepare('SELECT * FROM repeater_tabs WHERE project_id = ? ORDER BY sort_order ASC, created_at ASC')
    .all(projectId) as Array<{
      id: string; name: string; method: string; url: string; headers: string; body: string | null; sort_order: number
    }>
  return rows.map(r => ({
    id: r.id,
    name: r.name,
    method: r.method,
    url: r.url,
    headers: r.headers,
    body: r.body,
    sortOrder: r.sort_order
  }))
}

export function deleteRepeaterTab(tabId: string): boolean {
  const result = db().prepare('DELETE FROM repeater_tabs WHERE id = ?').run(tabId)
  return result.changes > 0
}

export function saveRepeaterHistory(
  tabId: string,
  request: HttpRequest,
  response: RepeaterResult | null,
  error: string | null
): string {
  const id = randomUUID()
  const now = new Date().toISOString()

  db().prepare(`
    INSERT INTO repeater_history (
      id, tab_id, request_method, request_url, request_headers, request_body,
      response_status_code, response_status_text, response_headers, response_body,
      response_duration, response_size, error, sent_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, tabId,
    request.method, request.url, JSON.stringify(request.headers), request.body || null,
    response?.statusCode ?? null, response?.statusText ?? null,
    response?.headers ?? null, response?.body ?? null,
    response?.duration ?? null, response?.size ?? null,
    error, now
  )

  return id
}
