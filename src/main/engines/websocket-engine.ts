import { ipcMain, BrowserWindow } from 'electron'
import { randomUUID } from 'crypto'
import { IncomingMessage } from 'http'
import { Socket } from 'net'
import { db } from '../database'
import { emitToRenderer } from './engine-manager'

interface WsFrame {
  id: string
  connectionId: string
  direction: 'client-to-server' | 'server-to-client'
  opcode: number
  payload: string
  timestamp: string
  modified: number
  originalPayload: string | null
}

interface WsConnection {
  id: string
  projectId: string
  url: string
  status: 'open' | 'closed'
  startedAt: string
  endedAt: string | null
}

let interceptEnabled = false
const interceptQueue = new Map<string, { frame: WsFrame; resolve: (action: 'forward' | 'drop', modified?: string) => void }>()
const activeConnections = new Map<string, { clientSocket: Socket; serverSocket: Socket }>()

function getActiveProjectId(): string | null {
  const row = db().prepare('SELECT id FROM projects WHERE is_active = 1 LIMIT 1').get() as any
  return row?.id ?? null
}

function saveConnection(conn: WsConnection): void {
  db().prepare(`
    INSERT OR REPLACE INTO websocket_connections (id, project_id, url, status, started_at, ended_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(conn.id, conn.projectId, conn.url, conn.status, conn.startedAt, conn.endedAt)
}

function saveFrame(frame: WsFrame): void {
  db().prepare(`
    INSERT INTO websocket_frames (id, connection_id, direction, opcode, payload, timestamp, modified, original_payload)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(frame.id, frame.connectionId, frame.direction, frame.opcode, frame.payload, frame.timestamp, frame.modified, frame.originalPayload)
}

function parseWsFrame(data: Buffer): { fin: boolean; opcode: number; payload: Buffer } | null {
  if (data.length < 2) return null
  const firstByte = data[0]
  const secondByte = data[1]
  const fin = !!(firstByte & 0x80)
  const opcode = firstByte & 0x0f
  const masked = !!(secondByte & 0x80)
  let payloadLength = secondByte & 0x7f
  let offset = 2

  if (payloadLength === 126) {
    if (data.length < 4) return null
    payloadLength = data.readUInt16BE(2)
    offset = 4
  } else if (payloadLength === 127) {
    if (data.length < 10) return null
    payloadLength = Number(data.readBigUInt64BE(2))
    offset = 10
  }

  let maskKey: Buffer | null = null
  if (masked) {
    if (data.length < offset + 4) return null
    maskKey = data.subarray(offset, offset + 4)
    offset += 4
  }

  if (data.length < offset + payloadLength) return null

  const payload = Buffer.alloc(payloadLength)
  data.copy(payload, 0, offset, offset + payloadLength)

  if (maskKey) {
    for (let i = 0; i < payload.length; i++) {
      payload[i] ^= maskKey[i % 4]
    }
  }

  return { fin, opcode, payload }
}

function buildWsFrame(opcode: number, payload: Buffer, mask: boolean): Buffer {
  let header: Buffer
  const payloadLen = payload.length

  if (payloadLen < 126) {
    header = Buffer.alloc(2)
    header[0] = 0x80 | opcode // FIN + opcode
    header[1] = mask ? (0x80 | payloadLen) : payloadLen
  } else if (payloadLen < 65536) {
    header = Buffer.alloc(4)
    header[0] = 0x80 | opcode
    header[1] = mask ? (0x80 | 126) : 126
    header.writeUInt16BE(payloadLen, 2)
  } else {
    header = Buffer.alloc(10)
    header[0] = 0x80 | opcode
    header[1] = mask ? (0x80 | 127) : 127
    header.writeBigUInt64BE(BigInt(payloadLen), 2)
  }

  if (mask) {
    const maskKey = Buffer.alloc(4)
    for (let i = 0; i < 4; i++) maskKey[i] = Math.floor(Math.random() * 256)
    const masked = Buffer.alloc(payload.length)
    for (let i = 0; i < payload.length; i++) masked[i] = payload[i] ^ maskKey[i % 4]
    return Buffer.concat([header, maskKey, masked])
  }

  return Buffer.concat([header, payload])
}

export function handleWebSocketUpgrade(
  req: IncomingMessage,
  clientSocket: Socket,
  head: Buffer,
  targetHost: string,
  targetPort: number
): void {
  const projectId = getActiveProjectId()
  if (!projectId) return

  const connId = randomUUID()
  const wsUrl = `wss://${targetHost}:${targetPort}${req.url || '/'}`

  const conn: WsConnection = {
    id: connId,
    projectId,
    url: wsUrl,
    status: 'open',
    startedAt: new Date().toISOString(),
    endedAt: null,
  }
  saveConnection(conn)

  const serverSocket = new Socket()
  serverSocket.connect(targetPort, targetHost, () => {
    // Forward the original upgrade request
    const upgradeReq = `GET ${req.url || '/'} HTTP/1.1\r\n` +
      Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n'
    serverSocket.write(upgradeReq)
  })

  activeConnections.set(connId, { clientSocket, serverSocket })

  let serverHandshakeDone = false
  let handshakeBuffer = ''

  serverSocket.on('data', (data: Buffer) => {
    if (!serverHandshakeDone) {
      handshakeBuffer += data.toString()
      const headerEnd = handshakeBuffer.indexOf('\r\n\r\n')
      if (headerEnd === -1) return
      serverHandshakeDone = true
      clientSocket.write(handshakeBuffer.substring(0, headerEnd + 4))
      const remaining = Buffer.from(handshakeBuffer.substring(headerEnd + 4), 'binary')
      if (remaining.length > 0) {
        processFrame(remaining, connId, 'server-to-client', clientSocket, true)
      }
      return
    }
    processFrame(data, connId, 'server-to-client', clientSocket, true)
  })

  clientSocket.on('data', (data: Buffer) => {
    if (!serverHandshakeDone) return
    processFrame(data, connId, 'client-to-server', serverSocket, false)
  })

  const cleanup = () => {
    conn.status = 'closed'
    conn.endedAt = new Date().toISOString()
    saveConnection(conn)
    activeConnections.delete(connId)
    emitToRenderer('event:websocket:closed', { connectionId: connId })
    clientSocket.destroy()
    serverSocket.destroy()
  }

  clientSocket.on('close', cleanup)
  clientSocket.on('error', cleanup)
  serverSocket.on('close', cleanup)
  serverSocket.on('error', cleanup)

  if (head && head.length > 0) {
    processFrame(head, connId, 'client-to-server', serverSocket, false)
  }

  emitToRenderer('event:websocket:opened', { connectionId: connId, url: wsUrl })
}

function processFrame(
  data: Buffer,
  connectionId: string,
  direction: 'client-to-server' | 'server-to-client',
  targetSocket: Socket,
  fromServer: boolean
): void {
  const parsed = parseWsFrame(data)
  if (!parsed) {
    targetSocket.write(data)
    return
  }

  const payloadStr = parsed.opcode === 1 ? parsed.payload.toString('utf-8') : parsed.payload.toString('base64')
  const frame: WsFrame = {
    id: randomUUID(),
    connectionId,
    direction,
    opcode: parsed.opcode,
    payload: payloadStr,
    timestamp: new Date().toISOString(),
    modified: 0,
    originalPayload: null,
  }

  saveFrame(frame)
  emitToRenderer('event:websocket:frame', frame)

  if (interceptEnabled) {
    new Promise<void>((resolve) => {
      interceptQueue.set(frame.id, {
        frame,
        resolve: (action, modified) => {
          if (action === 'drop') {
            resolve()
            return
          }
          if (modified && modified !== payloadStr) {
            frame.modified = 1
            frame.originalPayload = payloadStr
            frame.payload = modified
            const buf = parsed.opcode === 1 ? Buffer.from(modified, 'utf-8') : Buffer.from(modified, 'base64')
            targetSocket.write(buildWsFrame(parsed.opcode, buf, !fromServer))
          } else {
            targetSocket.write(data)
          }
          resolve()
        },
      })
      emitToRenderer('event:websocket:intercepted', frame)
      setTimeout(() => {
        if (interceptQueue.has(frame.id)) {
          interceptQueue.delete(frame.id)
          targetSocket.write(data)
          resolve()
        }
      }, 5 * 60 * 1000)
    })
  } else {
    targetSocket.write(data)
  }
}

export function registerWebSocketHandlers(): void {
  ipcMain.handle('websocket:history', async (_e, params?: { connectionId?: string; limit?: number; offset?: number }) => {
    try {
      const limit = params?.limit || 200
      const offset = params?.offset || 0
      let rows: any[]
      if (params?.connectionId) {
        rows = db().prepare('SELECT * FROM websocket_frames WHERE connection_id = ? ORDER BY timestamp DESC LIMIT ? OFFSET ?')
          .all(params.connectionId, limit, offset)
      } else {
        rows = db().prepare('SELECT * FROM websocket_frames ORDER BY timestamp DESC LIMIT ? OFFSET ?')
          .all(limit, offset)
      }
      const connections = db().prepare('SELECT * FROM websocket_connections ORDER BY started_at DESC LIMIT 100').all()
      return { success: true, data: { frames: rows, connections } }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('websocket:connections', async () => {
    try {
      const rows = db().prepare('SELECT * FROM websocket_connections ORDER BY started_at DESC LIMIT 200').all()
      return { success: true, data: rows }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  ipcMain.handle('websocket:intercept-toggle', async (_e, enabled: boolean) => {
    interceptEnabled = enabled
    if (!enabled) {
      for (const [id, item] of interceptQueue) {
        item.resolve('forward')
        interceptQueue.delete(id)
      }
    }
    return { success: true, data: { interceptEnabled } }
  })

  ipcMain.handle('websocket:forward', async (_e, frameId: string, modifiedPayload?: string) => {
    const item = interceptQueue.get(frameId)
    if (!item) return { success: false, error: 'Frame not found in intercept queue' }
    item.resolve('forward', modifiedPayload)
    interceptQueue.delete(frameId)
    return { success: true }
  })

  ipcMain.handle('websocket:drop', async (_e, frameId: string) => {
    const item = interceptQueue.get(frameId)
    if (!item) return { success: false, error: 'Frame not found in intercept queue' }
    item.resolve('drop')
    interceptQueue.delete(frameId)
    return { success: true }
  })

  ipcMain.handle('websocket:send-custom', async (_e, connectionId: string, payload: string, opcode?: number) => {
    const conn = activeConnections.get(connectionId)
    if (!conn) return { success: false, error: 'Connection not found or closed' }
    try {
      const oc = opcode ?? 1
      const buf = oc === 1 ? Buffer.from(payload, 'utf-8') : Buffer.from(payload, 'base64')
      const frame = buildWsFrame(oc, buf, true)
      conn.serverSocket.write(frame)

      const frameRecord: WsFrame = {
        id: randomUUID(),
        connectionId,
        direction: 'client-to-server',
        opcode: oc,
        payload,
        timestamp: new Date().toISOString(),
        modified: 0,
        originalPayload: null,
      }
      saveFrame(frameRecord)
      emitToRenderer('event:websocket:frame', frameRecord)
      return { success: true, data: frameRecord }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })
}
