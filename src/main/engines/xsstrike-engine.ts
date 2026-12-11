import { ipcMain, BrowserWindow } from 'electron'
import * as http from 'http'
import * as https from 'https'
import * as url from 'url'

export interface XSSTrikeResult {
  url: string
  parameter: string
  payload: string
  status: 'reflected' | 'filtered' | 'blocked' | 'error'
  reflection?: string
  confidence: number
  waf?: string
}

export interface XSSTrikeOptions {
  targetUrl: string
  payloads: string[]
  method: 'GET' | 'POST'
  parameter: string
  headers?: Record<string, string>
  delay?: number
  timeout?: number
  proxy?: { host: string; port: number }
  encode?: 'url' | 'double-url' | 'html' | 'unicode' | 'none'
}

const WAF_SIGNATURES: Record<string, string[]> = {
  'Cloudflare': ['cf-ray', 'cloudflare', '__cfduid'],
  'AWS WAF': ['x-amzn-requestid', 'awselb'],
  'Akamai': ['akamai', 'akamaighost'],
  'Imperva': ['incapsula', 'imperva', 'visid_incap'],
  'ModSecurity': ['mod_security', 'modsecurity', 'noyb'],
  'Sucuri': ['sucuri', 'x-sucuri-id'],
  'F5 BIG-IP': ['bigip', 'f5', 'ts='],
  'Barracuda': ['barracuda', 'barra_counter_session'],
  'Fortinet': ['fortigate', 'fortiwan'],
  'DenyAll': ['conditionblocked', 'denyall'],
}

function encodePayload(payload: string, encoding: string): string {
  switch (encoding) {
    case 'url': return encodeURIComponent(payload)
    case 'double-url': return encodeURIComponent(encodeURIComponent(payload))
    case 'html': return [...payload].map(c => `&#${c.charCodeAt(0)};`).join('')
    case 'unicode': return [...payload].map(c => `\\u${('0000' + c.charCodeAt(0).toString(16)).slice(-4)}`).join('')
    default: return payload
  }
}

function detectWAF(headers: Record<string, string>, body: string): string | null {
  const combined = (JSON.stringify(headers) + body).toLowerCase()
  for (const [name, sigs] of Object.entries(WAF_SIGNATURES)) {
    for (const sig of sigs) {
      if (combined.includes(sig.toLowerCase())) return name
    }
  }
  return null
}

function makeRequest(
  targetUrl: string,
  method: string,
  params: Record<string, string>,
  headers: Record<string, string>,
  timeout: number,
  proxy?: { host: string; port: number }
): Promise<{ status: number; headers: Record<string, string>; body: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl)
    const isHttps = parsed.protocol === 'https:'

    if (method === 'GET') {
      const qs = new URLSearchParams(params).toString()
      parsed.search = qs ? `?${qs}` : ''
    }

    const options: http.RequestOptions = {
      hostname: proxy ? proxy.host : parsed.hostname,
      port: proxy ? proxy.port : (parsed.port || (isHttps ? 443 : 80)),
      path: proxy ? parsed.href : `${parsed.pathname}${parsed.search}`,
      method,
      headers: {
        'User-Agent': 'HexForge-XSStrike/1.0',
        'Accept': 'text/html,application/xhtml+xml,*/*',
        'Connection': 'close',
        ...headers,
      },
      timeout,
      rejectUnauthorized: false,
    }

    if (method === 'POST') {
      const body = new URLSearchParams(params).toString()
      options.headers!['Content-Type'] = 'application/x-www-form-urlencoded'
      options.headers!['Content-Length'] = Buffer.byteLength(body).toString()
    }

    const lib = (proxy || !isHttps) ? http : https
    const req = lib.request(options, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', chunk => { body += chunk })
      res.on('end', () => {
        resolve({
          status: res.statusCode || 0,
          headers: res.headers as Record<string, string>,
          body,
        })
      })
    })

    req.on('error', reject)
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')) })

    if (method === 'POST') {
      req.write(new URLSearchParams(params).toString())
    }
    req.end()
  })
}

async function testPayload(
  targetUrl: string,
  method: string,
  parameter: string,
  payload: string,
  encoding: string,
  headers: Record<string, string>,
  timeout: number,
  proxy?: { host: string; port: number }
): Promise<XSSTrikeResult> {
  const encoded = encodePayload(payload, encoding)
  const marker = `xss${Math.random().toString(36).slice(2, 8)}`
  const testPayload = `${marker}${encoded}${marker}`
  const params: Record<string, string> = { [parameter]: testPayload }

  try {
    const resp = await makeRequest(targetUrl, method, params, headers, timeout, proxy)
    const bodyLower = resp.body.toLowerCase()
    const waf = detectWAF(resp.headers, resp.body)

    if (String(resp.status).startsWith('4') || String(resp.status).startsWith('5')) {
      return {
        url: targetUrl,
        parameter,
        payload,
        status: 'blocked',
        confidence: 0,
        waf: waf || undefined,
      }
    }

    const markerPos = bodyLower.indexOf(marker)
    if (markerPos !== -1) {
      const reflectedSection = resp.body.substring(
        Math.max(0, markerPos - 20),
        Math.min(resp.body.length, markerPos + testPayload.length + 20)
      )

      const payloadLower = payload.toLowerCase()
      const isFullReflection = bodyLower.includes(payloadLower) || bodyLower.includes(encoded.toLowerCase())

      let confidence = 50
      if (isFullReflection) {
        confidence = 90
        if (bodyLower.includes(`<script`) && bodyLower.includes(payloadLower)) confidence = 95
        if (bodyLower.includes(`onerror=`) || bodyLower.includes(`onload=`)) confidence = 95
      }

      return {
        url: targetUrl,
        parameter,
        payload,
        status: isFullReflection ? 'reflected' : 'filtered',
        reflection: reflectedSection,
        confidence,
        waf: waf || undefined,
      }
    }

    return {
      url: targetUrl,
      parameter,
      payload,
      status: 'filtered',
      confidence: 0,
      waf: waf || undefined,
    }
  } catch (err) {
    return {
      url: targetUrl,
      parameter,
      payload,
      status: 'error',
      confidence: 0,
    }
  }
}

export function registerXSStrikeHandlers(): void {
  let scanning = false
  let cancelRequested = false

  ipcMain.handle('xsstrike:scan', async (_event, options: XSSTrikeOptions) => {
    if (scanning) return { error: 'Scan already in progress' }
    scanning = true
    cancelRequested = false

    const results: XSSTrikeResult[] = []
    const delay = options.delay || 100
    const timeout = options.timeout || 10000
    const encoding = options.encode || 'none'
    const mainWindow = BrowserWindow.getAllWindows()[0]

    try {
      for (let i = 0; i < options.payloads.length; i++) {
        if (cancelRequested) break

        const payload = options.payloads[i]
        const result = await testPayload(
          options.targetUrl,
          options.method,
          options.parameter,
          payload,
          encoding,
          options.headers || {},
          timeout,
          options.proxy
        )

        results.push(result)

        if (mainWindow) {
          mainWindow.webContents.send('xsstrike:progress', {
            current: i + 1,
            total: options.payloads.length,
            result,
          })
        }

        if (delay > 0 && i < options.payloads.length - 1) {
          await new Promise(r => setTimeout(r, delay))
        }
      }
    } finally {
      scanning = false
    }

    return { results, total: results.length, reflected: results.filter(r => r.status === 'reflected').length }
  })

  ipcMain.handle('xsstrike:cancel', async () => {
    cancelRequested = true
    return { cancelled: true }
  })

  ipcMain.handle('xsstrike:detect-waf', async (_event, targetUrl: string) => {
    try {
      const resp = await makeRequest(targetUrl, 'GET', { test: '<script>alert(1)</script>' }, {}, 10000)
      const waf = detectWAF(resp.headers, resp.body)
      return { waf, status: resp.status, headers: resp.headers }
    } catch (err) {
      return { waf: null, error: String(err) }
    }
  })
}
