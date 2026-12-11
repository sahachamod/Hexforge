import { EventEmitter } from 'events'
import { randomUUID } from 'crypto'
import {
  sendHttpRequest,
  parseRawRequest,
  type HttpRequest,
  type HttpClientOptions
} from './http-client'

export type AttackType = 'sniper' | 'battering-ram' | 'pitchfork' | 'cluster-bomb'

export interface IntruderPosition {
  start: number
  end: number
}

export interface IntruderPayloadSet {
  items: string[]
  prefix: string
  suffix: string
  encoding: 'none' | 'url' | 'base64' | 'html'
}

export interface IntruderConfig {
  id: string
  attackType: AttackType
  requestTemplate: string
  baseUrl: string
  positions: IntruderPosition[]
  payloadSets: IntruderPayloadSet[]
  throttleMs: number
  concurrency: number
  maxRequests: number
  followRedirects: boolean
  timeout: number
  grepPatterns: string[]
}

export interface IntruderResult {
  index: number
  payload: string
  payloads: string[]
  statusCode: number | null
  responseLength: number | null
  duration: number | null
  error: string | null
  grepMatches: string[]
}

export interface IntruderProgress {
  attackId: string
  status: 'running' | 'completed' | 'cancelled' | 'error'
  total: number
  completed: number
  errors: number
  elapsedMs: number
}

const POSITION_MARKER = '§'

export function parsePositions(template: string): IntruderPosition[] {
  const positions: IntruderPosition[] = []
  let i = 0
  while (i < template.length) {
    const start = template.indexOf(POSITION_MARKER, i)
    if (start === -1) break
    const end = template.indexOf(POSITION_MARKER, start + 1)
    if (end === -1) break
    positions.push({ start, end: end + 1 })
    i = end + 1
  }
  return positions
}

function applyEncoding(value: string, encoding: IntruderPayloadSet['encoding']): string {
  switch (encoding) {
    case 'url':
      return encodeURIComponent(value)
    case 'base64':
      return Buffer.from(value).toString('base64')
    case 'html':
      return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
    default:
      return value
  }
}

function transformPayload(raw: string, set: IntruderPayloadSet): string {
  const encoded = applyEncoding(raw, set.encoding)
  return set.prefix + encoded + set.suffix
}

function substitutePayloads(
  template: string,
  positions: IntruderPosition[],
  payloads: string[]
): string {
  let result = ''
  let cursor = 0
  for (let i = 0; i < positions.length; i++) {
    const pos = positions[i]
    result += template.slice(cursor, pos.start)
    result += payloads[i] ?? ''
    cursor = pos.end
  }
  result += template.slice(cursor)
  return result
}

function* generatePayloadCombinations(
  config: IntruderConfig
): Generator<{ payloads: string[]; displayPayload: string }> {
  const { attackType, positions, payloadSets } = config

  if (positions.length === 0 || payloadSets.length === 0) return

  const sets = payloadSets.map((s) => s.items.map((item) => transformPayload(item, s)))

  switch (attackType) {
    case 'sniper': {
      const items = sets[0] || []
      for (let posIdx = 0; posIdx < positions.length; posIdx++) {
        for (const payload of items) {
          const payloads = positions.map((_, i) => {
            if (i === posIdx) return payload
            const original = config.requestTemplate.slice(positions[i].start + 1, positions[i].end - 1)
            return original
          })
          yield { payloads, displayPayload: payload }
        }
      }
      break
    }
    case 'battering-ram': {
      const items = sets[0] || []
      for (const payload of items) {
        const payloads = positions.map(() => payload)
        yield { payloads, displayPayload: payload }
      }
      break
    }
    case 'pitchfork': {
      const maxLen = Math.min(...sets.map((s) => s.length))
      for (let i = 0; i < maxLen; i++) {
        const payloads = positions.map((_, posIdx) => (sets[posIdx] || [])[i] || '')
        yield { payloads, displayPayload: payloads.join(' | ') }
      }
      break
    }
    case 'cluster-bomb': {
      const indices = positions.map(() => 0)
      const lengths = positions.map((_, i) => (sets[i] || sets[0] || []).length)

      if (lengths.some((l) => l === 0)) return

      let done = false
      while (!done) {
        const payloads = positions.map((_, i) => {
          const set = sets[i] || sets[0] || []
          return set[indices[i]] || ''
        })
        yield { payloads, displayPayload: payloads.join(' | ') }

        let carry = true
        for (let i = indices.length - 1; i >= 0 && carry; i--) {
          indices[i]++
          if (indices[i] >= lengths[i]) {
            indices[i] = 0
            if (i === 0) done = true
          } else {
            carry = false
          }
        }
      }
      break
    }
  }
}

function countTotalPayloads(config: IntruderConfig): number {
  const { attackType, positions, payloadSets } = config
  const sets = payloadSets.map((s) => s.items.length)
  if (positions.length === 0 || sets.length === 0) return 0

  switch (attackType) {
    case 'sniper':
      return positions.length * (sets[0] || 0)
    case 'battering-ram':
      return sets[0] || 0
    case 'pitchfork':
      return Math.min(...sets)
    case 'cluster-bomb': {
      let total = 1
      for (let i = 0; i < positions.length; i++) {
        total *= sets[i] || sets[0] || 1
      }
      return total
    }
  }
}

function grepResponse(body: string, patterns: string[]): string[] {
  const matches: string[] = []
  for (const pattern of patterns) {
    try {
      const re = new RegExp(pattern, 'gi')
      const m = body.match(re)
      if (m) matches.push(...m)
    } catch {
      if (body.includes(pattern)) matches.push(pattern)
    }
  }
  return matches
}

export class IntruderAttack extends EventEmitter {
  readonly id: string
  private config: IntruderConfig
  private cancelled = false
  private completedCount = 0
  private errorCount = 0
  private startTime = 0
  private total = 0

  constructor(config: IntruderConfig) {
    super()
    this.id = config.id || randomUUID()
    this.config = config
    this.total = Math.min(countTotalPayloads(config), config.maxRequests || Infinity)
  }

  async run(): Promise<void> {
    this.startTime = Date.now()
    this.emitProgress('running')

    const gen = generatePayloadCombinations(this.config)
    const semaphore = new Semaphore(this.config.concurrency || 5)
    const promises: Promise<void>[] = []
    let index = 0

    for (const { payloads, displayPayload } of gen) {
      if (this.cancelled) break
      if (index >= (this.config.maxRequests || Infinity)) break

      const currentIndex = index++
      const rawRequest = substitutePayloads(this.config.requestTemplate, this.config.positions, payloads)

      const task = semaphore.acquire().then(async (release) => {
        if (this.cancelled) {
          release()
          return
        }

        if (this.config.throttleMs > 0 && currentIndex > 0) {
          await sleep(this.config.throttleMs)
        }

        try {
          const request = parseRawRequest(rawRequest, this.config.baseUrl)
          const opts: HttpClientOptions = {
            timeout: this.config.timeout || 30000,
            followRedirects: this.config.followRedirects,
            rejectUnauthorized: false
          }

          const response = await sendHttpRequest(request, opts)
          const grepMatches = grepResponse(response.body, this.config.grepPatterns)

          const result: IntruderResult = {
            index: currentIndex,
            payload: displayPayload,
            payloads,
            statusCode: response.statusCode,
            responseLength: response.size,
            duration: Math.round(response.duration),
            error: null,
            grepMatches
          }

          this.completedCount++
          this.emit('result', result)
          this.emitProgress('running')
        } catch (err: unknown) {
          this.completedCount++
          this.errorCount++
          const errorMsg = err instanceof Error ? err.message : String(err)
          const result: IntruderResult = {
            index: currentIndex,
            payload: displayPayload,
            payloads,
            statusCode: null,
            responseLength: null,
            duration: null,
            error: errorMsg,
            grepMatches: []
          }
          this.emit('result', result)
          this.emitProgress('running')
        } finally {
          release()
        }
      })

      promises.push(task)
    }

    await Promise.allSettled(promises)

    if (this.cancelled) {
      this.emitProgress('cancelled')
    } else {
      this.emitProgress('completed')
    }
  }

  cancel(): void {
    this.cancelled = true
  }

  getProgress(): IntruderProgress {
    return {
      attackId: this.id,
      status: this.cancelled ? 'cancelled' : 'running',
      total: this.total,
      completed: this.completedCount,
      errors: this.errorCount,
      elapsedMs: Date.now() - this.startTime
    }
  }

  private emitProgress(status: IntruderProgress['status']): void {
    this.emit('progress', {
      attackId: this.id,
      status,
      total: this.total,
      completed: this.completedCount,
      errors: this.errorCount,
      elapsedMs: Date.now() - this.startTime
    } as IntruderProgress)
  }
}

class Semaphore {
  private permits: number
  private queue: Array<() => void> = []

  constructor(permits: number) {
    this.permits = permits
  }

  async acquire(): Promise<() => void> {
    if (this.permits > 0) {
      this.permits--
      return () => this.release()
    }
    return new Promise<() => void>((resolve) => {
      this.queue.push(() => {
        this.permits--
        resolve(() => this.release())
      })
    })
  }

  private release(): void {
    this.permits++
    const next = this.queue.shift()
    if (next) next()
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
