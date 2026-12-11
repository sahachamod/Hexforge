import * as http from 'http'
import * as https from 'https'
import { URL } from 'url'

export interface HttpRequest {
  method: string
  url: string
  headers: Record<string, string>
  body: string | null
}

export interface HttpResponse {
  statusCode: number
  statusText: string
  headers: Record<string, string>
  body: string
  duration: number
  size: number
}

export interface HttpClientOptions {
  timeout?: number
  followRedirects?: boolean
  maxRedirects?: number
  rejectUnauthorized?: boolean
  signal?: AbortSignal
  upstreamProxy?: {
    host: string
    port: number
    type: 'http'
    auth?: { username: string; password: string }
  } | null
}

export function parseRawRequest(raw: string, defaultUrl?: string): HttpRequest {
  const lines = raw.split(/\r?\n/)
  const requestLine = lines[0] || ''
  const parts = requestLine.split(' ')
  const method = parts[0] || 'GET'
  let pathOrUrl = parts[1] || '/'

  let host = ''
  const headerLines: string[] = []
  let bodyStart = -1
  for (let i = 1; i < lines.length; i++) {
    if (lines[i] === '') {
      bodyStart = i + 1
      break
    }
    headerLines.push(lines[i])
  }

  const headers: Record<string, string> = {}
  for (const line of headerLines) {
    const colonIdx = line.indexOf(':')
    if (colonIdx > 0) {
      const key = line.slice(0, colonIdx).trim()
      const value = line.slice(colonIdx + 1).trim()
      headers[key] = value
      if (key.toLowerCase() === 'host') host = value
    }
  }

  const body = bodyStart >= 0 ? lines.slice(bodyStart).join('\n') || null : null

  let url: string
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    url = pathOrUrl
  } else if (defaultUrl) {
    try {
      const base = new URL(defaultUrl)
      url = `${base.protocol}//${host || base.host}${pathOrUrl}`
    } catch {
      url = `https://${host}${pathOrUrl}`
    }
  } else {
    const scheme = headers['X-Scheme'] || 'https'
    url = `${scheme}://${host}${pathOrUrl}`
  }

  return { method, url, headers, body }
}

export function serializeRequest(req: HttpRequest): string {
  let parsed: URL
  try {
    parsed = new URL(req.url)
  } catch {
    return `${req.method} ${req.url} HTTP/1.1\n${Object.entries(req.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}${req.body ? '\n\n' + req.body : ''}`
  }
  const pathAndQuery = parsed.pathname + parsed.search
  const lines = [`${req.method} ${pathAndQuery} HTTP/1.1`]
  if (!req.headers['Host'] && !req.headers['host']) {
    lines.push(`Host: ${parsed.host}`)
  }
  for (const [k, v] of Object.entries(req.headers)) {
    lines.push(`${k}: ${v}`)
  }
  if (req.body) {
    lines.push('')
    lines.push(req.body)
  }
  return lines.join('\r\n')
}

export function parseHeaderString(headerStr: string): Record<string, string> {
  const headers: Record<string, string> = {}
  for (const line of headerStr.split(/\r?\n/)) {
    const colonIdx = line.indexOf(':')
    if (colonIdx > 0) {
      headers[line.slice(0, colonIdx).trim()] = line.slice(colonIdx + 1).trim()
    }
  }
  return headers
}

export async function sendHttpRequest(
  request: HttpRequest,
  options: HttpClientOptions = {}
): Promise<HttpResponse> {
  const {
    timeout = 30000,
    followRedirects = false,
    maxRedirects = 10,
    rejectUnauthorized = false,
    signal,
    upstreamProxy
  } = options

  return doRequest(request, { timeout, followRedirects, maxRedirects, rejectUnauthorized, signal, upstreamProxy }, 0)
}

async function doRequest(
  request: HttpRequest,
  options: Required<Omit<HttpClientOptions, 'upstreamProxy'>> & { upstreamProxy?: HttpClientOptions['upstreamProxy'] },
  redirectCount: number
): Promise<HttpResponse> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) {
      return reject(new Error('Request aborted'))
    }

    let parsed: URL
    try {
      parsed = new URL(request.url)
    } catch (e) {
      return reject(new Error(`Invalid URL: ${request.url}`))
    }

    const isHttps = parsed.protocol === 'https:'
    const mod = isHttps ? https : http

    const reqHeaders = { ...request.headers }
    if (!reqHeaders['Host'] && !reqHeaders['host']) {
      reqHeaders['Host'] = parsed.host
    }
    if (request.body && !reqHeaders['Content-Length'] && !reqHeaders['content-length']) {
      reqHeaders['Content-Length'] = String(Buffer.byteLength(request.body))
    }

    const reqOptions: http.RequestOptions = {
      method: request.method,
      hostname: parsed.hostname,
      port: parsed.port || (isHttps ? 443 : 80),
      path: parsed.pathname + parsed.search,
      headers: reqHeaders,
      timeout: options.timeout,
      rejectUnauthorized: options.rejectUnauthorized,
      signal: options.signal ?? undefined
    }

    if (options.upstreamProxy && options.upstreamProxy.type === 'http') {
      reqOptions.hostname = options.upstreamProxy.host
      reqOptions.port = options.upstreamProxy.port
      reqOptions.path = request.url
      if (options.upstreamProxy.auth) {
        const auth = Buffer.from(
          `${options.upstreamProxy.auth.username}:${options.upstreamProxy.auth.password}`
        ).toString('base64')
        reqHeaders['Proxy-Authorization'] = `Basic ${auth}`
      }
    }

    const startTime = process.hrtime.bigint()

    const req = mod.request(reqOptions, (res) => {
      const chunks: Buffer[] = []
      res.on('data', (chunk: Buffer) => chunks.push(chunk))
      res.on('end', () => {
        const endTime = process.hrtime.bigint()
        const duration = Number(endTime - startTime) / 1e6

        const bodyBuf = Buffer.concat(chunks)
        const body = bodyBuf.toString('utf-8')
        const size = bodyBuf.length

        const responseHeaders: Record<string, string> = {}
        for (const [key, val] of Object.entries(res.headers)) {
          if (val) responseHeaders[key] = Array.isArray(val) ? val.join(', ') : val
        }

        const statusCode = res.statusCode || 0
        const statusText = res.statusMessage || ''

        if (
          options.followRedirects &&
          redirectCount < options.maxRedirects &&
          [301, 302, 303, 307, 308].includes(statusCode)
        ) {
          const location = responseHeaders['location']
          if (location) {
            let redirectUrl: string
            try {
              redirectUrl = new URL(location, request.url).toString()
            } catch {
              redirectUrl = location
            }
            const newMethod = [301, 302, 303].includes(statusCode) ? 'GET' : request.method
            const newBody = [301, 302, 303].includes(statusCode) ? null : request.body
            return doRequest(
              { ...request, method: newMethod, url: redirectUrl, body: newBody },
              options,
              redirectCount + 1
            ).then(resolve, reject)
          }
        }

        resolve({ statusCode, statusText, headers: responseHeaders, body, duration, size })
      })
      res.on('error', reject)
    })

    req.on('error', (err) => {
      reject(err)
    })

    req.on('timeout', () => {
      req.destroy(new Error('Request timed out'))
    })

    if (request.body) {
      req.write(request.body)
    }
    req.end()
  })
}
