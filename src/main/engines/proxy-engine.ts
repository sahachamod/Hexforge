import { createServer, IncomingMessage, ServerResponse, request as httpRequest } from 'http'
import { request as httpsRequest, RequestOptions } from 'https'
import { createServer as createTlsServer, connect as tlsConnect, TLSSocket } from 'tls'
import { Socket, createConnection } from 'net'
import { URL } from 'url'
import { EventEmitter } from 'events'
import { randomUUID } from 'crypto'
import { createGunzip, createInflate, createBrotliDecompress } from 'zlib'
import { generateHostCert, ensureCA } from './cert-manager'

// ── Types ────────────────────────────────────────────────────────────

export interface ProxyConfig {
  listenAddress: string
  listenPort: number
  interceptEnabled: boolean
  interceptRequests: boolean
  interceptResponses: boolean
  upstreamProxy: { host: string; port: number; type: string } | null
  connectionTimeout: number
}

export interface InterceptedItem {
  id: string
  transactionId: string
  type: 'request'
  method: string
  url: string
  headers: Record<string, string>
  body: string | null
  timestamp: string
  resolve: (action: 'forward' | 'drop', modified?: ModifiedRequest) => void
}

export interface ModifiedRequest {
  method?: string
  url?: string
  headers?: Record<string, string>
  body?: string | null
}

export interface TransactionRecord {
  id: string
  host: string
  port: number
  method: string
  url: string
  path: string
  scheme: string
  requestHeaders: Record<string, string>
  requestBody: string | null
  requestContentType: string | null
  responseStatusCode: number | null
  responseStatusText: string | null
  responseHeaders: Record<string, string> | null
  responseBody: string | null
  responseContentType: string | null
  responseLength: number | null
  duration: number | null
  timestamp: string
  source: string
}

// ── Proxy Engine ─────────────────────────────────────────────────────

export class ProxyEngine extends EventEmitter {
  private server: ReturnType<typeof createServer> | null = null
  private config: ProxyConfig
  private running = false
  private totalRequests = 0
  private interceptedCount = 0
  private interceptQueue = new Map<string, InterceptedItem>()
  private activeConnections = new Set<Socket>()

  constructor(config?: Partial<ProxyConfig>) {
    super()
    this.config = {
      listenAddress: '127.0.0.1',
      listenPort: 8080,
      interceptEnabled: false,
      interceptRequests: true,
      interceptResponses: false,
      upstreamProxy: null,
      connectionTimeout: 30000,
      ...config
    }
  }

  async start(): Promise<void> {
    if (this.running) return

    ensureCA()

    return new Promise((resolve, reject) => {
      this.server = createServer()

      this.server.on('request', (req, res) => this.handleHttpRequest(req, res))
      this.server.on('connect', (req, clientSocket, head) => this.handleConnect(req, clientSocket, head))
      this.server.on('error', (err) => {
        this.emit('error', err)
        if (!this.running) reject(err)
      })

      this.server.on('connection', (socket: Socket) => {
        this.activeConnections.add(socket)
        socket.on('close', () => this.activeConnections.delete(socket))
      })

      this.server.listen(this.config.listenPort, this.config.listenAddress, () => {
        this.running = true
        this.emit('started', this.getStatus())
        resolve()
      })
    })
  }

  async stop(): Promise<void> {
    if (!this.running || !this.server) return

    return new Promise((resolve) => {
      // Reject any pending intercepts
      for (const [, item] of this.interceptQueue) {
        item.resolve('drop')
      }
      this.interceptQueue.clear()

      // Destroy all active connections
      for (const socket of this.activeConnections) {
        socket.destroy()
      }
      this.activeConnections.clear()

      this.server!.close(() => {
        this.running = false
        this.server = null
        this.emit('stopped')
        resolve()
      })
    })
  }

  getStatus() {
    return {
      running: this.running,
      address: this.config.listenAddress,
      port: this.config.listenPort,
      interceptEnabled: this.config.interceptEnabled,
      totalRequests: this.totalRequests,
      interceptedCount: this.interceptedCount
    }
  }

  setInterceptEnabled(enabled: boolean): void {
    this.config.interceptEnabled = enabled
    this.emit('interceptToggled', enabled)
  }

  getInterceptQueue(): InterceptedItem[] {
    return Array.from(this.interceptQueue.values()).map((item) => ({
      ...item,
      resolve: undefined as any // Strip the resolve function for serialization
    }))
  }

  forwardRequest(id: string, modified?: ModifiedRequest): boolean {
    const item = this.interceptQueue.get(id)
    if (!item) return false
    item.resolve('forward', modified)
    this.interceptQueue.delete(id)
    return true
  }

  dropRequest(id: string): boolean {
    const item = this.interceptQueue.get(id)
    if (!item) return false
    item.resolve('drop')
    this.interceptQueue.delete(id)
    return true
  }

  updateConfig(config: Partial<ProxyConfig>): void {
    Object.assign(this.config, config)
  }

  // ── HTTP (plain) request handler ──────────────────────────────────

  private async handleHttpRequest(clientReq: IncomingMessage, clientRes: ServerResponse): Promise<void> {
    this.totalRequests++
    const startTime = Date.now()
    const txId = randomUUID()

    try {
      const targetUrl = new URL(clientReq.url || '/')
      const headers = this.flattenHeaders(clientReq.rawHeaders)
      const body = await this.readBody(clientReq)

      let method = clientReq.method || 'GET'
      let url = clientReq.url || '/'
      let reqHeaders = headers

      // Intercept if enabled
      if (this.config.interceptEnabled && this.config.interceptRequests) {
        const interceptResult = await this.interceptRequest(txId, method, url, headers, body)
        if (interceptResult === null) {
          // Dropped
          clientRes.writeHead(502, { 'Content-Type': 'text/plain' })
          clientRes.end('Request dropped by HexForge proxy')
          return
        }
        method = interceptResult.method || method
        url = interceptResult.url || url
        reqHeaders = interceptResult.headers || reqHeaders
      }

      const parsedUrl = new URL(url)

      const options: RequestOptions = {
        hostname: parsedUrl.hostname,
        port: parseInt(parsedUrl.port) || 80,
        path: parsedUrl.pathname + parsedUrl.search,
        method,
        headers: this.recordToNodeHeaders(reqHeaders),
        timeout: this.config.connectionTimeout
      }

      // Remove proxy-specific headers
      delete (options.headers as Record<string, any>)['proxy-connection']

      const proxyReq = httpRequest(options, async (proxyRes) => {
        const rawBuf = await this.readBodyRaw(proxyRes)
        const resHeaders = this.flattenHeaders(proxyRes.rawHeaders)
        const duration = Date.now() - startTime

        // Decompress for storage/display
        const contentEncoding = resHeaders['content-encoding'] || resHeaders['Content-Encoding']
        const decompressedBody = rawBuf ? await this.decompressBody(rawBuf, contentEncoding) : null

        const transaction: TransactionRecord = {
          id: txId,
          host: parsedUrl.hostname,
          port: parseInt(parsedUrl.port) || 80,
          method,
          url,
          path: parsedUrl.pathname,
          scheme: 'http',
          requestHeaders: reqHeaders,
          requestBody: body,
          requestContentType: reqHeaders['content-type'] || null,
          responseStatusCode: proxyRes.statusCode || null,
          responseStatusText: proxyRes.statusMessage || null,
          responseHeaders: resHeaders,
          responseBody: decompressedBody,
          responseContentType: resHeaders['content-type'] || null,
          responseLength: rawBuf ? rawBuf.length : null,
          duration,
          timestamp: new Date().toISOString(),
          source: 'proxy'
        }
        this.emit('transaction', transaction)

        // Forward original compressed response to client
        const filteredHeaders: Record<string, string | string[]> = {}
        for (const [k, v] of Object.entries(resHeaders)) {
          filteredHeaders[k] = v
        }
        clientRes.writeHead(proxyRes.statusCode || 502, filteredHeaders)
        if (rawBuf) clientRes.end(rawBuf)
        else clientRes.end()
      })

      proxyReq.on('error', (err) => {
        this.emit('error', err)
        if (!clientRes.headersSent) {
          clientRes.writeHead(502, { 'Content-Type': 'text/plain' })
          clientRes.end(`Proxy error: ${err.message}`)
        }
      })

      proxyReq.on('timeout', () => {
        proxyReq.destroy(new Error('Connection timeout'))
      })

      if (body) proxyReq.write(body)
      proxyReq.end()
    } catch (err: any) {
      this.emit('error', err)
      if (!clientRes.headersSent) {
        clientRes.writeHead(502, { 'Content-Type': 'text/plain' })
        clientRes.end(`Proxy error: ${err.message}`)
      }
    }
  }

  // ── HTTPS CONNECT handler ──────────────────────────────────────────

  private async handleConnect(req: IncomingMessage, clientSocket: Socket, head: Buffer): Promise<void> {
    this.totalRequests++
    const [hostname, portStr] = (req.url || '').split(':')
    const port = parseInt(portStr) || 443

    try {
      // Generate a TLS cert for this host
      const { cert, key } = generateHostCert(hostname)

      // Tell the client the tunnel is established
      clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n')

      // Create a TLS server to terminate the client's TLS
      const tlsServer = createTlsServer({ key, cert }, (tlsClientSocket) => {
        this.handleTlsClient(tlsClientSocket, hostname, port)
      })

      // We don't actually listen on a port — pipe the existing socket into the TLS server
      tlsServer.emit('connection', clientSocket)
      if (head && head.length > 0) {
        clientSocket.unshift(head)
      }
    } catch (err: any) {
      this.emit('error', err)
      clientSocket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n')
      clientSocket.end()
    }
  }

  private handleTlsClient(tlsClientSocket: TLSSocket, hostname: string, port: number): void {
    // The tlsClientSocket is now a decrypted stream from the client.
    // We parse HTTP requests from it manually.
    let buffer = ''

    const onData = (chunk: Buffer) => {
      buffer += chunk.toString('binary')
      this.tryParseHttpFromBuffer(buffer, tlsClientSocket, hostname, port, (remaining) => {
        buffer = remaining
      })
    }

    tlsClientSocket.on('data', onData)
    tlsClientSocket.on('error', (err) => {
      this.emit('error', err)
    })
    tlsClientSocket.on('end', () => {
      // Connection closed
    })
  }

  private tryParseHttpFromBuffer(
    buffer: string,
    clientSocket: TLSSocket,
    hostname: string,
    port: number,
    setRemaining: (remaining: string) => void
  ): void {
    // Find the end of headers
    const headerEnd = buffer.indexOf('\r\n\r\n')
    if (headerEnd === -1) {
      setRemaining(buffer)
      return
    }

    const headerSection = buffer.substring(0, headerEnd)
    const lines = headerSection.split('\r\n')
    const requestLine = lines[0]
    const [method, path, httpVersion] = requestLine.split(' ')

    const headers: Record<string, string> = {}
    for (let i = 1; i < lines.length; i++) {
      const colonIdx = lines[i].indexOf(':')
      if (colonIdx > 0) {
        const name = lines[i].substring(0, colonIdx).trim().toLowerCase()
        const value = lines[i].substring(colonIdx + 1).trim()
        headers[name] = value
      }
    }

    const contentLength = parseInt(headers['content-length'] || '0')
    const afterHeaders = buffer.substring(headerEnd + 4)

    if (afterHeaders.length < contentLength) {
      // We haven't received the full body yet, wait for more data
      setRemaining(buffer)
      return
    }

    const body = contentLength > 0 ? afterHeaders.substring(0, contentLength) : null
    const remaining = afterHeaders.substring(contentLength)
    setRemaining(remaining)

    const fullUrl = `https://${hostname}${port !== 443 ? ':' + port : ''}${path}`

    this.processHttpsRequest(method, fullUrl, path, hostname, port, headers, body, clientSocket)
  }

  private async processHttpsRequest(
    method: string,
    fullUrl: string,
    path: string,
    hostname: string,
    port: number,
    headers: Record<string, string>,
    body: string | null,
    clientSocket: TLSSocket
  ): Promise<void> {
    const startTime = Date.now()
    const txId = randomUUID()

    let reqMethod = method
    let reqUrl = fullUrl
    let reqHeaders = { ...headers }
    let reqBody = body

    // Intercept if enabled
    if (this.config.interceptEnabled && this.config.interceptRequests) {
      const interceptResult = await this.interceptRequest(txId, reqMethod, reqUrl, reqHeaders, reqBody)
      if (interceptResult === null) {
        const dropResponse = 'HTTP/1.1 502 Bad Gateway\r\nContent-Length: 31\r\nConnection: close\r\n\r\nRequest dropped by HexForge proxy'
        clientSocket.write(Buffer.from(dropResponse, 'binary'))
        return
      }
      reqMethod = interceptResult.method || reqMethod
      reqUrl = interceptResult.url || reqUrl
      reqHeaders = interceptResult.headers || reqHeaders
      reqBody = interceptResult.body !== undefined ? interceptResult.body : reqBody
    }

    try {
      const options: RequestOptions = {
        hostname,
        port,
        path,
        method: reqMethod,
        headers: reqHeaders,
        timeout: this.config.connectionTimeout,
        rejectUnauthorized: false // We're a security testing proxy
      }

      const proxyReq = httpsRequest(options, async (proxyRes) => {
        const rawBuf = await this.readBodyRaw(proxyRes)
        const resHeaders = this.flattenHeaders(proxyRes.rawHeaders)
        const duration = Date.now() - startTime

        // Decompress for storage/display
        const contentEncoding = resHeaders['content-encoding'] || resHeaders['Content-Encoding']
        const decompressedBody = rawBuf ? await this.decompressBody(rawBuf, contentEncoding) : null

        const transaction: TransactionRecord = {
          id: txId,
          host: hostname,
          port,
          method: reqMethod,
          url: reqUrl,
          path,
          scheme: 'https',
          requestHeaders: reqHeaders,
          requestBody: reqBody,
          requestContentType: reqHeaders['content-type'] || null,
          responseStatusCode: proxyRes.statusCode || null,
          responseStatusText: proxyRes.statusMessage || null,
          responseHeaders: resHeaders,
          responseBody: decompressedBody,
          responseContentType: resHeaders['content-type'] || null,
          responseLength: rawBuf ? rawBuf.length : null,
          duration,
          timestamp: new Date().toISOString(),
          source: 'proxy'
        }
        this.emit('transaction', transaction)

        // Build raw HTTP response to send back through TLS socket (original compressed)
        let statusLine = `HTTP/1.1 ${proxyRes.statusCode} ${proxyRes.statusMessage}\r\n`
        let responseHeaderStr = ''
        for (const [k, v] of Object.entries(resHeaders)) {
          responseHeaderStr += `${k}: ${v}\r\n`
        }

        if (rawBuf && !resHeaders['content-length']) {
          responseHeaderStr += `Content-Length: ${rawBuf.length}\r\n`
        }

        const responseRaw = statusLine + responseHeaderStr + '\r\n'

        try {
          clientSocket.write(Buffer.from(responseRaw, 'binary'))
          if (rawBuf) {
            clientSocket.write(rawBuf)
          }
        } catch {
          // Client socket closed
        }
      })

      proxyReq.on('error', (err) => {
        this.emit('error', err)
        try {
          const errResponse = `HTTP/1.1 502 Bad Gateway\r\nContent-Length: ${err.message.length}\r\n\r\n${err.message}`
          clientSocket.write(Buffer.from(errResponse, 'binary'))
        } catch {
          // Client already closed
        }
      })

      proxyReq.on('timeout', () => {
        proxyReq.destroy(new Error('Upstream connection timeout'))
      })

      if (reqBody) proxyReq.write(Buffer.from(reqBody, 'binary'))
      proxyReq.end()
    } catch (err: any) {
      this.emit('error', err)
      try {
        clientSocket.write(Buffer.from(`HTTP/1.1 502 Bad Gateway\r\nContent-Length: 13\r\n\r\nProxy error.\r\n`, 'binary'))
      } catch { /* ignore */ }
    }
  }

  // ── Interception ───────────────────────────────────────────────────

  private interceptRequest(
    txId: string,
    method: string,
    url: string,
    headers: Record<string, string>,
    body: string | null
  ): Promise<ModifiedRequest | null> {
    return new Promise((resolve) => {
      this.interceptedCount++
      const id = randomUUID()

      const item: InterceptedItem = {
        id,
        transactionId: txId,
        type: 'request',
        method,
        url,
        headers: { ...headers },
        body,
        timestamp: new Date().toISOString(),
        resolve: (action, modified) => {
          if (action === 'drop') {
            resolve(null)
          } else {
            resolve(modified || { method, url, headers, body })
          }
        }
      }

      this.interceptQueue.set(id, item)
      this.emit('intercepted', {
        id: item.id,
        transactionId: item.transactionId,
        type: item.type,
        method: item.method,
        url: item.url,
        headers: item.headers,
        body: item.body,
        timestamp: item.timestamp
      })

      // Auto-timeout: forward after 5 minutes if not actioned
      setTimeout(() => {
        if (this.interceptQueue.has(id)) {
          this.interceptQueue.delete(id)
          resolve({ method, url, headers, body })
        }
      }, 5 * 60 * 1000)
    })
  }

  // ── Utilities ──────────────────────────────────────────────────────

  private flattenHeaders(rawHeaders: string[]): Record<string, string> {
    const result: Record<string, string> = {}
    for (let i = 0; i < rawHeaders.length; i += 2) {
      const name = rawHeaders[i].toLowerCase()
      result[name] = rawHeaders[i + 1]
    }
    return result
  }

  private recordToNodeHeaders(headers: Record<string, string>): Record<string, string> {
    const result: Record<string, string> = {}
    for (const [k, v] of Object.entries(headers)) {
      // Skip hop-by-hop headers
      if (['proxy-connection', 'proxy-authorization', 'proxy-authenticate'].includes(k.toLowerCase())) continue
      result[k] = v
    }
    return result
  }

  private readBodyRaw(stream: IncomingMessage | import('stream').Readable): Promise<Buffer | null> {
    return new Promise((resolve) => {
      const chunks: Buffer[] = []
      stream.on('data', (chunk: Buffer) => chunks.push(chunk))
      stream.on('end', () => {
        if (chunks.length === 0) resolve(null)
        else resolve(Buffer.concat(chunks))
      })
      stream.on('error', () => resolve(null))
    })
  }

  private readBody(stream: IncomingMessage | import('stream').Readable): Promise<string | null> {
    return new Promise((resolve) => {
      const chunks: Buffer[] = []
      stream.on('data', (chunk: Buffer) => chunks.push(chunk))
      stream.on('end', () => {
        if (chunks.length === 0) resolve(null)
        else resolve(Buffer.concat(chunks).toString('binary'))
      })
      stream.on('error', () => resolve(null))
    })
  }

  private decompressBody(rawBuf: Buffer, encoding: string | undefined): Promise<string> {
    if (!encoding) return Promise.resolve(rawBuf.toString('utf-8'))
    const enc = encoding.toLowerCase().trim()
    return new Promise((resolve) => {
      let decompressor: import('stream').Transform | null = null
      if (enc === 'gzip' || enc === 'x-gzip') decompressor = createGunzip()
      else if (enc === 'deflate') decompressor = createInflate()
      else if (enc === 'br') {
        try { decompressor = createBrotliDecompress() } catch { /* brotli not available */ }
      }
      if (!decompressor) {
        resolve(rawBuf.toString('utf-8'))
        return
      }
      const chunks: Buffer[] = []
      decompressor.on('data', (chunk: Buffer) => chunks.push(chunk))
      decompressor.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')))
      decompressor.on('error', () => resolve(rawBuf.toString('binary')))
      decompressor.end(rawBuf)
    })
  }
}
