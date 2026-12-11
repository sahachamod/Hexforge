import { ipcMain } from 'electron'
import { createServer, IncomingMessage, ServerResponse, Server } from 'http'
import { randomUUID, randomBytes } from 'crypto'
import { db } from '../database'
import { emitToRenderer } from './engine-manager'

let server: Server | null = null
let serverPort = 9090
let running = false

function getActiveProjectId(): string | null {
  const row = db().prepare('SELECT id FROM projects WHERE is_active = 1 LIMIT 1').get() as any
  return row?.id ?? null
}

function generateToken(): string {
  return randomBytes(12).toString('hex')
}

function saveInteraction(token: string, type: string, remoteAddr: string, requestData: string): string {
  const id = randomUUID()
  const timestamp = new Date().toISOString()
  db().prepare(`
    INSERT INTO collaborator_interactions (id, token, type, remote_addr, request_data, timestamp)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, token, type, remoteAddr, requestData, timestamp)
  return id
}

function handleIncomingRequest(req: IncomingMessage, res: ServerResponse): void {
  const remoteAddr = req.socket.remoteAddress || 'unknown'
  const url = req.url || '/'
  const parts = url.split('/').filter(Boolean)
  const token = parts[0] || 'unknown'

  const chunks: Buffer[] = []
  req.on('data', (chunk: Buffer) => chunks.push(chunk))
  req.on('end', () => {
    const body = Buffer.concat(chunks).toString()
    const requestData = JSON.stringify({
      method: req.method,
      url: req.url,
      headers: req.headers,
      body: body || null,
      remoteAddr,
      timestamp: new Date().toISOString(),
    })

    const interactionId = saveInteraction(token, 'http', remoteAddr, requestData)

    emitToRenderer('event:collaborator:interaction', {
      id: interactionId,
      token,
      type: 'http',
      remoteAddr,
      method: req.method,
      url: req.url,
      timestamp: new Date().toISOString(),
    })

    // Return a minimal response so the callback is "invisible"
    res.writeHead(200, {
      'Content-Type': 'text/html',
      'Cache-Control': 'no-cache',
      'X-HexForge-Token': token,
    })
    res.end(`<html><body></body></html>`)
  })
}

function startServer(port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (running) {
      resolve()
      return
    }
    serverPort = port
    server = createServer(handleIncomingRequest)
    server.on('error', (err) => {
      if (!running) reject(err)
    })
    server.listen(port, '0.0.0.0', () => {
      running = true
      resolve()
    })
  })
}

function stopServer(): Promise<void> {
  return new Promise((resolve) => {
    if (!running || !server) {
      running = false
      resolve()
      return
    }
    server.close(() => {
      running = false
      server = null
      resolve()
    })
  })
}

export function registerCollaboratorHandlers(): void {
  ipcMain.handle('collaborator:start', async (_e, port?: number) => {
    try {
      await startServer(port || 9090)
      return { success: true, data: { running: true, port: serverPort } }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('collaborator:stop', async () => {
    try {
      await stopServer()
      return { success: true, data: { running: false } }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('collaborator:status', async () => {
    return { success: true, data: { running, port: serverPort } }
  })

  ipcMain.handle('collaborator:generate-token', async () => {
    try {
      const token = generateToken()
      const baseUrl = `http://127.0.0.1:${serverPort}`
      return {
        success: true,
        data: {
          token,
          payloads: {
            http: `${baseUrl}/${token}`,
            img: `<img src="${baseUrl}/${token}/img">`,
            script: `<script src="${baseUrl}/${token}/js"></script>`,
            fetch: `fetch('${baseUrl}/${token}/fetch')`,
            curl: `curl ${baseUrl}/${token}/curl`,
            xmlhttp: `var x=new XMLHttpRequest();x.open('GET','${baseUrl}/${token}/xhr');x.send()`,
            iframe: `<iframe src="${baseUrl}/${token}/iframe"></iframe>`,
            ssrf: `${baseUrl}/${token}/ssrf`,
            xxe: `<!DOCTYPE foo [<!ENTITY xxe SYSTEM "${baseUrl}/${token}/xxe">]><foo>&xxe;</foo>`,
          },
        },
      }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('collaborator:poll', async (_e, token: string) => {
    try {
      const rows = db().prepare(
        'SELECT * FROM collaborator_interactions WHERE token = ? ORDER BY timestamp DESC'
      ).all(token)
      return {
        success: true,
        data: {
          token,
          triggered: rows.length > 0,
          count: rows.length,
          interactions: rows,
        },
      }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('collaborator:list-interactions', async (_e, params?: { limit?: number; offset?: number }) => {
    try {
      const limit = params?.limit || 200
      const offset = params?.offset || 0
      const rows = db().prepare(
        'SELECT * FROM collaborator_interactions ORDER BY timestamp DESC LIMIT ? OFFSET ?'
      ).all(limit, offset)
      const total = (db().prepare('SELECT COUNT(*) as cnt FROM collaborator_interactions').get() as any).cnt
      return { success: true, data: { interactions: rows, total } }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('collaborator:clear', async (_e, token?: string) => {
    try {
      if (token) {
        db().prepare('DELETE FROM collaborator_interactions WHERE token = ?').run(token)
      } else {
        db().prepare('DELETE FROM collaborator_interactions').run()
      }
      return { success: true }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })
}
