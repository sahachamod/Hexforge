import { EventEmitter } from 'events'
import { randomUUID } from 'crypto'
import http from 'http'
import https from 'https'
import { URL } from 'url'
import { db } from '../database'
import {
  getAllRules, getPassiveRules, getActiveRules,
  type ScannerRule, type ScanTransaction, type ScanFinding, type SendRequestFn
} from './scanner-rules/index'

export interface ScanConfig {
  id: string
  projectId: string
  targetUrl: string
  scanType: 'passive' | 'active' | 'full'
  checkCategories: string[]
  maxRequests: number
  concurrency: number
  respectScope: boolean
}

export interface ScanStatus {
  scanId: string
  status: 'queued' | 'running' | 'paused' | 'completed' | 'cancelled' | 'error'
  totalChecks: number
  completedChecks: number
  findingsCount: number
  startedAt: string
  elapsedMs: number
  currentRule?: string
}

export class ScannerEngine extends EventEmitter {
  private activeScan: ScanConfig | null = null
  private status: ScanStatus | null = null
  private cancelled = false
  private paused = false
  private seenFindings = new Set<string>()

  startScan(config: ScanConfig): string {
    if (this.activeScan) {
      throw new Error('A scan is already running. Stop it before starting a new one.')
    }

    const scanId = config.id || randomUUID()
    this.activeScan = { ...config, id: scanId }
    this.cancelled = false
    this.paused = false
    this.seenFindings.clear()

    this.status = {
      scanId,
      status: 'running',
      totalChecks: 0,
      completedChecks: 0,
      findingsCount: 0,
      startedAt: new Date().toISOString(),
      elapsedMs: 0
    }

    this.runScan().catch(err => {
      if (this.status) {
        this.status.status = 'error'
        this.emit('error', { scanId, error: err.message })
      }
    })

    return scanId
  }

  stopScan(): void {
    this.cancelled = true
    if (this.status) {
      this.status.status = 'cancelled'
      this.emit('progress', { ...this.status })
    }
  }

  pauseScan(): void {
    this.paused = true
    if (this.status) {
      this.status.status = 'paused'
      this.emit('progress', { ...this.status })
    }
  }

  resumeScan(): void {
    this.paused = false
    if (this.status) {
      this.status.status = 'running'
      this.emit('progress', { ...this.status })
    }
  }

  getStatus(): ScanStatus | null {
    if (this.status) {
      this.status.elapsedMs = Date.now() - new Date(this.status.startedAt).getTime()
    }
    return this.status ? { ...this.status } : null
  }

  private async runScan(): Promise<void> {
    const config = this.activeScan!
    const startTime = Date.now()

    let rules: ScannerRule[] = []
    if (config.scanType === 'passive') {
      rules = getPassiveRules()
    } else if (config.scanType === 'active') {
      rules = getActiveRules()
    } else {
      rules = getAllRules()
    }

    if (config.checkCategories.length > 0) {
      rules = rules.filter(r => config.checkCategories.includes(r.category))
    }

    const transactions = this.getTransactions(config)
    const totalChecks = transactions.length * rules.length
    this.status!.totalChecks = totalChecks

    this.emit('progress', { ...this.status })

    const sendRequest = this.createSendRequest(config)
    let requestCount = 0

    for (const tx of transactions) {
      if (this.cancelled) break

      while (this.paused && !this.cancelled) {
        await new Promise(resolve => setTimeout(resolve, 500))
      }
      if (this.cancelled) break

      const scanTx = this.rowToScanTransaction(tx)

      for (const rule of rules) {
        if (this.cancelled) break

        while (this.paused && !this.cancelled) {
          await new Promise(resolve => setTimeout(resolve, 500))
        }
        if (this.cancelled) break

        if (requestCount >= config.maxRequests && rule.type === 'active') {
          this.status!.completedChecks++
          continue
        }

        this.status!.currentRule = rule.name

        try {
          const wrappedSend: SendRequestFn = async (opts) => {
            requestCount++
            return sendRequest(opts)
          }

          const results = await rule.check(scanTx, rule.type === 'active' ? wrappedSend : undefined)

          for (const finding of results) {
            if (!finding.found) continue
            const dedupeKey = `${rule.id}:${finding.affectedUrl}:${finding.parameter || ''}`
            if (this.seenFindings.has(dedupeKey)) continue
            this.seenFindings.add(dedupeKey)

            const findingId = randomUUID()
            this.saveFinding(config.projectId, {
              id: findingId,
              ruleId: rule.id,
              ruleName: rule.name,
              ...finding
            })

            this.status!.findingsCount++
            this.emit('finding', {
              scanId: config.id,
              findingId,
              rule: rule.name,
              ...finding
            })
          }
        } catch (err) {
          // Rule failed, continue with next rule
        }

        this.status!.completedChecks++
        this.status!.elapsedMs = Date.now() - startTime
        this.emit('progress', { ...this.status })
      }
    }

    if (!this.cancelled) {
      this.status!.status = 'completed'
      this.status!.elapsedMs = Date.now() - startTime
      this.emit('progress', { ...this.status })
      this.emit('complete', { scanId: config.id, findingsCount: this.status!.findingsCount })
    }

    this.activeScan = null
  }

  private getTransactions(config: ScanConfig): any[] {
    const database = db()
    if (config.targetUrl) {
      try {
        const url = new URL(config.targetUrl)
        return database.prepare(
          'SELECT * FROM http_transactions WHERE project_id = ? AND host = ? ORDER BY timestamp DESC LIMIT 1000'
        ).all(config.projectId, url.hostname)
      } catch {
        return database.prepare(
          'SELECT * FROM http_transactions WHERE project_id = ? ORDER BY timestamp DESC LIMIT 1000'
        ).all(config.projectId)
      }
    }
    return database.prepare(
      'SELECT * FROM http_transactions WHERE project_id = ? ORDER BY timestamp DESC LIMIT 1000'
    ).all(config.projectId)
  }

  private rowToScanTransaction(row: any): ScanTransaction {
    return {
      id: row.id,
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
      responseLength: row.response_length
    }
  }

  private createSendRequest(_config: ScanConfig): SendRequestFn {
    return (opts) => {
      return new Promise((resolve, reject) => {
        const startTime = Date.now()
        let parsedUrl: URL
        try {
          parsedUrl = new URL(opts.url)
        } catch {
          return reject(new Error(`Invalid URL: ${opts.url}`))
        }

        const isHttps = parsedUrl.protocol === 'https:'
        const mod = isHttps ? https : http

        const reqOpts: http.RequestOptions = {
          hostname: parsedUrl.hostname,
          port: parsedUrl.port || (isHttps ? 443 : 80),
          path: parsedUrl.pathname + parsedUrl.search,
          method: opts.method,
          headers: opts.headers,
          timeout: 15000,
          rejectUnauthorized: false
        }

        const req = mod.request(reqOpts, (res) => {
          const chunks: Buffer[] = []
          res.on('data', (chunk: Buffer) => chunks.push(chunk))
          res.on('end', () => {
            const body = Buffer.concat(chunks).toString('utf-8')
            const headers: Record<string, string> = {}
            for (const [k, v] of Object.entries(res.headers)) {
              if (typeof v === 'string') headers[k] = v
              else if (Array.isArray(v)) headers[k] = v.join(', ')
            }
            resolve({
              statusCode: res.statusCode || 0,
              headers,
              body,
              duration: Date.now() - startTime
            })
          })
        })

        req.on('error', reject)
        req.on('timeout', () => {
          req.destroy()
          reject(new Error('Request timed out'))
        })

        if (opts.body) req.write(opts.body)
        req.end()
      })
    }
  }

  private saveFinding(projectId: string, finding: any): void {
    const now = new Date().toISOString()
    try {
      db().prepare(`
        INSERT INTO findings (id, project_id, title, category, cwe, severity, affected_url, method, parameter,
          description, evidence, remediation, confidence, verification_state, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'potential', ?, ?)
      `).run(
        finding.id,
        projectId,
        finding.ruleName || 'Unknown',
        finding.ruleId || 'unknown',
        null,
        finding.severity,
        finding.affectedUrl || '',
        null,
        finding.parameter || null,
        finding.description || '',
        finding.evidence || '',
        finding.remediation || '',
        finding.confidence || 'tentative',
        now,
        now
      )
    } catch {
      // duplicate or DB error — skip
    }
  }
}

let instance: ScannerEngine | null = null

export function getScannerEngine(): ScannerEngine {
  if (!instance) instance = new ScannerEngine()
  return instance
}
