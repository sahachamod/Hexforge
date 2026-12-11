import { EventEmitter } from 'events'
import { randomUUID } from 'crypto'
import http from 'http'
import https from 'https'
import { URL } from 'url'
import { db } from '../database'
import { BrowserRenderer, type RenderResult, type BrowserRendererConfig } from './browser-renderer'

export interface CrawlConfig {
  id: string
  projectId: string
  seedUrl: string
  maxDepth: number
  maxRequests: number
  concurrency: number
  respectScope: boolean
  includeHosts: string[]
  excludePaths: string[]
  followRedirects: boolean
  jsRendering?: boolean
  jsRenderConfig?: Partial<BrowserRendererConfig>
}

export interface CrawlStatus {
  crawlId: string
  status: 'running' | 'completed' | 'cancelled' | 'error'
  urlsDiscovered: number
  urlsCrawled: number
  formsFound: number
  paramsFound: number
  startedAt: string
  elapsedMs: number
}

interface DiscoveredUrl {
  url: string
  depth: number
  source: string
}

export class CrawlerEngine extends EventEmitter {
  private config: CrawlConfig | null = null
  private status: CrawlStatus | null = null
  private cancelled = false
  private visited = new Set<string>()
  private queue: DiscoveredUrl[] = []
  private activeRequests = 0
  private discoveredParams = new Set<string>()
  private discoveredForms = 0
  private browserRenderer: BrowserRenderer | null = null

  startCrawl(config: CrawlConfig): string {
    if (this.config) {
      throw new Error('A crawl is already running.')
    }

    const crawlId = config.id || randomUUID()
    this.config = { ...config, id: crawlId }
    this.cancelled = false
    this.visited.clear()
    this.queue = []
    this.activeRequests = 0
    this.discoveredParams.clear()
    this.discoveredForms = 0

    this.status = {
      crawlId,
      status: 'running',
      urlsDiscovered: 0,
      urlsCrawled: 0,
      formsFound: 0,
      paramsFound: 0,
      startedAt: new Date().toISOString(),
      elapsedMs: 0
    }

    if (config.jsRendering) {
      this.browserRenderer = new BrowserRenderer({
        maxConcurrency: Math.min(config.concurrency, 3),
        pageTimeout: 30000,
        waitAfterLoad: 2000,
        interceptAjax: true,
        executeScripts: true,
        captureDynamicRoutes: true,
        ...config.jsRenderConfig
      })
      this.browserRenderer.on('rendered', (info) => {
        this.emit('js-render', info)
      })
      this.browserRenderer.on('ajax', (info) => {
        this.emit('ajax-discovered', info)
      })
    }

    this.queue.push({ url: config.seedUrl, depth: 0, source: 'seed' })
    this.runCrawl().catch(err => {
      if (this.status) {
        this.status.status = 'error'
        this.emit('error', { crawlId, error: err.message })
      }
    })

    return crawlId
  }

  stopCrawl(): void {
    this.cancelled = true
    if (this.status) {
      this.status.status = 'cancelled'
      this.emit('progress', { ...this.status })
    }
  }

  getStatus(): CrawlStatus | null {
    if (this.status) {
      this.status.elapsedMs = Date.now() - new Date(this.status.startedAt).getTime()
    }
    return this.status ? { ...this.status } : null
  }

  private async runCrawl(): Promise<void> {
    const config = this.config!
    const startTime = Date.now()

    while (this.queue.length > 0 && !this.cancelled) {
      if (this.visited.size >= config.maxRequests) break

      const batch: DiscoveredUrl[] = []
      while (batch.length < config.concurrency && this.queue.length > 0) {
        const item = this.queue.shift()!
        const normalized = this.normalizeUrl(item.url)
        if (!normalized || this.visited.has(normalized)) continue
        if (item.depth > config.maxDepth) continue
        if (!this.isInScope(normalized)) continue
        this.visited.add(normalized)
        batch.push({ ...item, url: normalized })
      }

      if (batch.length === 0) {
        if (this.queue.length === 0) break
        continue
      }

      await Promise.all(batch.map(item => this.crawlUrl(item)))

      this.status!.elapsedMs = Date.now() - startTime
      this.emit('progress', { ...this.status })
    }

    if (!this.cancelled) {
      this.status!.status = 'completed'
      this.status!.elapsedMs = Date.now() - startTime
      this.emit('progress', { ...this.status })
      this.emit('complete', {
        crawlId: config.id,
        urlsCrawled: this.visited.size,
        formsFound: this.discoveredForms,
        paramsFound: this.discoveredParams.size
      })
    }

    if (this.browserRenderer) {
      await this.browserRenderer.destroy()
      this.browserRenderer = null
    }
    this.config = null
  }

  private async crawlUrl(item: DiscoveredUrl): Promise<void> {
    const config = this.config!

    try {
      if (this.browserRenderer) {
        await this.crawlUrlWithRenderer(item)
      } else {
        await this.crawlUrlStatic(item)
      }
    } catch {
      // request failed, continue
    }
  }

  private async crawlUrlWithRenderer(item: DiscoveredUrl): Promise<void> {
    const config = this.config!

    const result: RenderResult = await this.browserRenderer!.renderPage(item.url)
    this.status!.urlsCrawled++

    const statusCode = result.errors.length > 0 ? 0 : 200
    this.saveTransaction(config.projectId, result.finalUrl, statusCode, {}, result.html, result.timings.totalMs)

    // Links from rendered DOM — includes SPA routes, lazy-loaded content, JS-generated links
    for (const link of result.links) {
      const normalized = this.normalizeUrl(link)
      if (normalized && !this.visited.has(normalized) && this.isInScope(normalized)) {
        this.queue.push({ url: normalized, depth: item.depth + 1, source: item.url })
        this.status!.urlsDiscovered++
      }
    }

    // Forms from rendered DOM — includes JS-injected forms, CSRF tokens, hidden fields
    this.discoveredForms += result.forms.length
    this.status!.formsFound = this.discoveredForms
    for (const form of result.forms) {
      for (const param of form.params) {
        this.discoveredParams.add(`${form.action}:${param.name}`)
      }
    }

    // AJAX/fetch endpoints captured by request interception
    for (const ajax of result.ajaxRequests) {
      const normalized = this.normalizeUrl(ajax.url)
      if (normalized && !this.visited.has(normalized) && this.isInScope(normalized)) {
        this.queue.push({ url: normalized, depth: item.depth + 1, source: `${item.url} [${ajax.type}]` })
        this.status!.urlsDiscovered++
      }
    }

    const urlParams = this.extractUrlParams(item.url)
    for (const p of urlParams) {
      this.discoveredParams.add(`${item.url}:${p}`)
    }
    this.status!.paramsFound = this.discoveredParams.size

    this.emit('url', {
      url: item.url,
      finalUrl: result.finalUrl,
      statusCode,
      depth: item.depth,
      jsRendered: true,
      linksFound: result.links.length,
      formsFound: result.forms.length,
      ajaxCaptured: result.ajaxRequests.length,
      scriptsFound: result.scripts.length
    })
  }

  private async crawlUrlStatic(item: DiscoveredUrl): Promise<void> {
    const config = this.config!

    const { statusCode, headers, body, duration } = await this.fetchUrl(item.url)

    this.status!.urlsCrawled++

    this.saveTransaction(config.projectId, item.url, statusCode, headers, body, duration)

    if (config.followRedirects && headers['location'] && statusCode >= 300 && statusCode < 400) {
      const redirectUrl = this.resolveUrl(item.url, headers['location'])
      if (redirectUrl) {
        this.queue.push({ url: redirectUrl, depth: item.depth, source: item.url })
        this.status!.urlsDiscovered++
      }
    }

    const contentType = headers['content-type'] || ''
    if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
      const links = this.extractLinks(item.url, body)
      for (const link of links) {
        if (!this.visited.has(link)) {
          this.queue.push({ url: link, depth: item.depth + 1, source: item.url })
          this.status!.urlsDiscovered++
        }
      }

      const forms = this.extractForms(item.url, body)
      this.discoveredForms += forms.length
      this.status!.formsFound = this.discoveredForms

      for (const form of forms) {
        for (const param of form.params) {
          this.discoveredParams.add(`${form.action}:${param}`)
        }
      }
      this.status!.paramsFound = this.discoveredParams.size
    }

    const urlParams = this.extractUrlParams(item.url)
    for (const p of urlParams) {
      this.discoveredParams.add(`${item.url}:${p}`)
    }
    this.status!.paramsFound = this.discoveredParams.size

    this.emit('url', { url: item.url, statusCode, depth: item.depth, jsRendered: false })
  }

  private fetchUrl(urlStr: string): Promise<{
    statusCode: number
    headers: Record<string, string>
    body: string
    duration: number
  }> {
    return new Promise((resolve, reject) => {
      const start = Date.now()
      let parsed: URL
      try { parsed = new URL(urlStr) } catch { return reject(new Error(`Invalid URL: ${urlStr}`)) }

      const isHttps = parsed.protocol === 'https:'
      const mod = isHttps ? https : http

      const opts: http.RequestOptions = {
        hostname: parsed.hostname,
        port: parsed.port || (isHttps ? 443 : 80),
        path: parsed.pathname + parsed.search,
        method: 'GET',
        headers: {
          'User-Agent': 'HexForge Crawler/0.1',
          'Accept': 'text/html,application/xhtml+xml,*/*',
          'Accept-Language': 'en-US,en;q=0.9'
        },
        timeout: 10000,
        rejectUnauthorized: false
      }

      const req = mod.request(opts, (res) => {
        const chunks: Buffer[] = []
        let totalSize = 0
        const maxSize = 5 * 1024 * 1024

        res.on('data', (chunk: Buffer) => {
          totalSize += chunk.length
          if (totalSize > maxSize) {
            req.destroy()
            return
          }
          chunks.push(chunk)
        })
        res.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf-8')
          const headers: Record<string, string> = {}
          for (const [k, v] of Object.entries(res.headers)) {
            if (typeof v === 'string') headers[k] = v
            else if (Array.isArray(v)) headers[k] = v.join(', ')
          }
          resolve({ statusCode: res.statusCode || 0, headers, body, duration: Date.now() - start })
        })
      })

      req.on('error', reject)
      req.on('timeout', () => { req.destroy(); reject(new Error('timeout')) })
      req.end()
    })
  }

  private extractLinks(baseUrl: string, html: string): string[] {
    const links: string[] = []
    const patterns = [
      /href\s*=\s*"([^"]+)"/gi,
      /href\s*=\s*'([^']+)'/gi,
      /src\s*=\s*"([^"]+)"/gi,
      /action\s*=\s*"([^"]+)"/gi
    ]

    for (const pattern of patterns) {
      let match
      while ((match = pattern.exec(html)) !== null) {
        const resolved = this.resolveUrl(baseUrl, match[1])
        if (resolved && this.isHttpUrl(resolved)) {
          links.push(resolved)
        }
      }
    }

    return [...new Set(links)]
  }

  private extractForms(baseUrl: string, html: string): Array<{ action: string; method: string; params: string[] }> {
    const forms: Array<{ action: string; method: string; params: string[] }> = []
    const formPattern = /<form[^>]*>([\s\S]*?)<\/form>/gi
    let formMatch

    while ((formMatch = formPattern.exec(html)) !== null) {
      const formTag = formMatch[0]
      const actionMatch = /action\s*=\s*["']([^"']+)["']/i.exec(formTag)
      const methodMatch = /method\s*=\s*["']([^"']+)["']/i.exec(formTag)
      const action = actionMatch ? this.resolveUrl(baseUrl, actionMatch[1]) || baseUrl : baseUrl
      const method = (methodMatch ? methodMatch[1] : 'GET').toUpperCase()

      const params: string[] = []
      const inputPattern = /(?:name|id)\s*=\s*["']([^"']+)["']/gi
      let inputMatch
      while ((inputMatch = inputPattern.exec(formMatch[1])) !== null) {
        params.push(inputMatch[1])
      }

      if (params.length > 0) {
        forms.push({ action, method, params })
      }
    }

    return forms
  }

  private extractUrlParams(url: string): string[] {
    try {
      const parsed = new URL(url)
      return Array.from(parsed.searchParams.keys())
    } catch {
      return []
    }
  }

  private resolveUrl(base: string, relative: string): string | null {
    try {
      if (relative.startsWith('javascript:') || relative.startsWith('mailto:') || relative.startsWith('tel:') || relative.startsWith('#') || relative.startsWith('data:')) {
        return null
      }
      return new URL(relative, base).toString().split('#')[0]
    } catch {
      return null
    }
  }

  private normalizeUrl(url: string): string | null {
    try {
      const parsed = new URL(url)
      parsed.hash = ''
      return parsed.toString()
    } catch {
      return null
    }
  }

  private isHttpUrl(url: string): boolean {
    return url.startsWith('http://') || url.startsWith('https://')
  }

  private isInScope(url: string): boolean {
    const config = this.config!
    try {
      const parsed = new URL(url)
      const seedParsed = new URL(config.seedUrl)

      if (config.respectScope && config.includeHosts.length > 0) {
        if (!config.includeHosts.some(h => parsed.hostname === h || parsed.hostname.endsWith('.' + h))) {
          return false
        }
      } else {
        if (parsed.hostname !== seedParsed.hostname) return false
      }

      for (const exclude of config.excludePaths) {
        if (parsed.pathname.startsWith(exclude)) return false
      }

      return true
    } catch {
      return false
    }
  }

  private saveTransaction(projectId: string, url: string, statusCode: number,
    headers: Record<string, string>, body: string, duration: number): void {
    try {
      const parsed = new URL(url)
      db().prepare(`
        INSERT OR IGNORE INTO http_transactions (id, project_id, host, port, method, url, path, scheme,
          request_headers, response_status_code, response_headers, response_body, response_content_type,
          response_length, duration, timestamp, source)
        VALUES (?, ?, ?, ?, 'GET', ?, ?, ?, '{}', ?, ?, ?, ?, ?, ?, ?, 'crawler')
      `).run(
        randomUUID(),
        projectId,
        parsed.hostname,
        parseInt(parsed.port) || (parsed.protocol === 'https:' ? 443 : 80),
        url,
        parsed.pathname + parsed.search,
        parsed.protocol.replace(':', ''),
        statusCode,
        JSON.stringify(headers),
        body.substring(0, 1024 * 1024),
        headers['content-type'] || null,
        body.length,
        duration,
        new Date().toISOString()
      )
    } catch {
      // skip save errors
    }
  }
}

let instance: CrawlerEngine | null = null

export function getCrawlerEngine(): CrawlerEngine {
  if (!instance) instance = new CrawlerEngine()
  return instance
}
