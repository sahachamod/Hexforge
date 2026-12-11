import { ipcMain } from 'electron'
import { sendHttpRequest } from './http-client'
import type { HttpRequest } from './http-client'

interface CaptureConfig {
  request: HttpRequest
  count?: number
  extraction: {
    type: 'header' | 'cookie' | 'regex'
    name?: string
    pattern?: string
  }
  delay?: number
  timeout?: number
}

interface CaptureSession {
  id: string
  status: 'capturing' | 'analyzing' | 'complete' | 'cancelled' | 'error'
  tokens: string[]
  progress: number
  total: number
  error?: string
  analysis?: AnalysisResult
}

interface AnalysisResult {
  tokenCount: number
  avgLength: number
  minLength: number
  maxLength: number
  shannon: number
  effectiveBits: number
  charFrequency: Record<string, number>
  positionEntropy: number[]
  monobitTest: { passed: boolean; stat: number; pValue: number }
  chiSquaredTest: { passed: boolean; stat: number; degreesOfFreedom: number; pValue: number }
  runsTest: { passed: boolean; observed: number; expected: number; zScore: number }
  quality: 'Excellent' | 'Good' | 'Moderate' | 'Poor'
  qualityScore: number
}

const sessions = new Map<string, CaptureSession>()
const abortControllers = new Map<string, AbortController>()

let sessionCounter = 0

function extractToken(response: { headers: Record<string, string>; body: string }, config: CaptureConfig['extraction']): string | null {
  switch (config.type) {
    case 'header': {
      const name = (config.name || '').toLowerCase()
      for (const [k, v] of Object.entries(response.headers)) {
        if (k.toLowerCase() === name) return v
      }
      return null
    }
    case 'cookie': {
      const setCookie = response.headers['set-cookie'] || ''
      const name = config.name || ''
      const match = setCookie.match(new RegExp(`(?:^|[;,]\\s*)${escapeRegex(name)}=([^;,]+)`))
      return match ? match[1] : null
    }
    case 'regex': {
      if (!config.pattern) return null
      const match = response.body.match(new RegExp(config.pattern))
      return match ? (match[1] || match[0]) : null
    }
    default:
      return null
  }
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function shannonEntropy(tokens: string[]): number {
  const allChars = tokens.join('')
  if (allChars.length === 0) return 0
  const freq: Record<string, number> = {}
  for (const c of allChars) freq[c] = (freq[c] || 0) + 1
  let entropy = 0
  const len = allChars.length
  for (const count of Object.values(freq)) {
    const p = count / len
    if (p > 0) entropy -= p * Math.log2(p)
  }
  return entropy
}

function charFrequency(tokens: string[]): Record<string, number> {
  const allChars = tokens.join('')
  const freq: Record<string, number> = {}
  for (const c of allChars) freq[c] = (freq[c] || 0) + 1
  const len = allChars.length || 1
  const result: Record<string, number> = {}
  for (const [c, count] of Object.entries(freq)) {
    result[c] = Math.round((count / len) * 10000) / 10000
  }
  return result
}

function positionEntropy(tokens: string[]): number[] {
  if (tokens.length === 0) return []
  const maxLen = Math.max(...tokens.map(t => t.length))
  const result: number[] = []

  for (let pos = 0; pos < maxLen; pos++) {
    const chars: string[] = []
    for (const t of tokens) {
      if (pos < t.length) chars.push(t[pos])
    }
    if (chars.length === 0) { result.push(0); continue }

    const freq: Record<string, number> = {}
    for (const c of chars) freq[c] = (freq[c] || 0) + 1

    let entropy = 0
    for (const count of Object.values(freq)) {
      const p = count / chars.length
      if (p > 0) entropy -= p * Math.log2(p)
    }
    result.push(Math.round(entropy * 1000) / 1000)
  }
  return result
}

function monobitTest(tokens: string[]): { passed: boolean; stat: number; pValue: number } {
  const allChars = tokens.join('')
  let ones = 0
  for (const c of allChars) {
    const code = c.charCodeAt(0)
    for (let bit = 0; bit < 8; bit++) {
      if ((code >> bit) & 1) ones++
    }
  }
  const totalBits = allChars.length * 8
  const stat = Math.abs(ones - totalBits / 2) / Math.sqrt(totalBits / 4)
  const pValue = erfc(stat / Math.sqrt(2))
  return { passed: pValue >= 0.01, stat: Math.round(stat * 1000) / 1000, pValue: Math.round(pValue * 10000) / 10000 }
}

function chiSquaredTest(tokens: string[]): { passed: boolean; stat: number; degreesOfFreedom: number; pValue: number } {
  const allChars = tokens.join('')
  if (allChars.length === 0) return { passed: false, stat: 0, degreesOfFreedom: 0, pValue: 0 }

  const freq: Record<string, number> = {}
  for (const c of allChars) freq[c] = (freq[c] || 0) + 1

  const uniqueChars = Object.keys(freq).length
  const expected = allChars.length / uniqueChars
  let chiSq = 0
  for (const count of Object.values(freq)) {
    chiSq += ((count - expected) ** 2) / expected
  }

  const df = uniqueChars - 1
  const pValue = 1 - chiSquaredCDF(chiSq, df)
  return {
    passed: pValue >= 0.01,
    stat: Math.round(chiSq * 100) / 100,
    degreesOfFreedom: df,
    pValue: Math.round(pValue * 10000) / 10000
  }
}

function runsTest(tokens: string[]): { passed: boolean; observed: number; expected: number; zScore: number } {
  const allChars = tokens.join('')
  if (allChars.length < 2) return { passed: false, observed: 0, expected: 0, zScore: 0 }

  const median = [...allChars].sort().at(Math.floor(allChars.length / 2))!.charCodeAt(0)
  const binary = [...allChars].map(c => c.charCodeAt(0) >= median ? 1 : 0)

  let runs = 1
  for (let i = 1; i < binary.length; i++) {
    if (binary[i] !== binary[i - 1]) runs++
  }

  const n1 = binary.filter(b => b === 1).length
  const n0 = binary.length - n1
  if (n1 === 0 || n0 === 0) return { passed: false, observed: runs, expected: 0, zScore: 0 }

  const expectedRuns = (2 * n1 * n0) / (n1 + n0) + 1
  const variance = (2 * n1 * n0 * (2 * n1 * n0 - n1 - n0)) / ((n1 + n0) ** 2 * (n1 + n0 - 1))
  const stdDev = Math.sqrt(variance)
  const zScore = stdDev > 0 ? (runs - expectedRuns) / stdDev : 0

  return {
    passed: Math.abs(zScore) < 2.576,
    observed: runs,
    expected: Math.round(expectedRuns * 100) / 100,
    zScore: Math.round(zScore * 1000) / 1000
  }
}

function erfc(x: number): number {
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429
  const p = 0.3275911
  const sign = x < 0 ? -1 : 1
  x = Math.abs(x)
  const t = 1.0 / (1.0 + p * x)
  const y = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x)
  return 1 - sign * y
}

function chiSquaredCDF(x: number, k: number): number {
  if (k <= 0 || x <= 0) return 0
  return lowerIncompleteGamma(k / 2, x / 2) / gamma(k / 2)
}

function gamma(z: number): number {
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z))
  z -= 1
  const g = 7
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]
  let x = c[0]
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i)
  const t = z + g + 0.5
  return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x
}

function lowerIncompleteGamma(s: number, x: number): number {
  let sum = 0, term = 1 / s
  for (let n = 0; n < 200; n++) {
    sum += term
    term *= x / (s + n + 1)
    if (Math.abs(term) < 1e-12) break
  }
  return Math.pow(x, s) * Math.exp(-x) * sum
}

function analyzeTokens(tokens: string[]): AnalysisResult {
  const lengths = tokens.map(t => t.length)
  const avgLength = lengths.reduce((a, b) => a + b, 0) / (lengths.length || 1)
  const shannon = shannonEntropy(tokens)
  const charset = new Set(tokens.join('')).size
  const effectiveBits = shannon * Math.log2(charset || 2)

  let quality: AnalysisResult['quality']
  if (shannon >= 7.5) quality = 'Excellent'
  else if (shannon >= 6.0) quality = 'Good'
  else if (shannon >= 4.0) quality = 'Moderate'
  else quality = 'Poor'

  return {
    tokenCount: tokens.length,
    avgLength: Math.round(avgLength * 100) / 100,
    minLength: Math.min(...lengths),
    maxLength: Math.max(...lengths),
    shannon: Math.round(shannon * 10000) / 10000,
    effectiveBits: Math.round(effectiveBits * 100) / 100,
    charFrequency: charFrequency(tokens),
    positionEntropy: positionEntropy(tokens),
    monobitTest: monobitTest(tokens),
    chiSquaredTest: chiSquaredTest(tokens),
    runsTest: runsTest(tokens),
    quality,
    qualityScore: Math.round(shannon * 100) / 100
  }
}

export function registerSequencerHandlers(): void {
  ipcMain.handle('sequencer:capture', async (_event, config: CaptureConfig) => {
    try {
      if (!config?.request?.url) return { success: false, error: 'Request URL is required' }
      if (!config?.extraction?.type) return { success: false, error: 'Extraction config is required (type: header|cookie|regex)' }

      const id = `seq-${++sessionCounter}-${Date.now()}`
      const count = Math.min(config.count || 100, 1000)
      const delay = config.delay || 0
      const timeout = config.timeout || 15000

      const session: CaptureSession = { id, status: 'capturing', tokens: [], progress: 0, total: count }
      sessions.set(id, session)

      const controller = new AbortController()
      abortControllers.set(id, controller)

      ;(async () => {
        try {
          for (let i = 0; i < count; i++) {
            if (controller.signal.aborted) {
              session.status = 'cancelled'
              return
            }

            try {
              const response = await sendHttpRequest(config.request, {
                timeout,
                followRedirects: true,
                maxRedirects: 3,
                rejectUnauthorized: false,
                signal: controller.signal
              })

              const token = extractToken(response, config.extraction)
              if (token) session.tokens.push(token)
            } catch (e) {
              if (controller.signal.aborted) { session.status = 'cancelled'; return }
            }

            session.progress = i + 1
            if (delay > 0 && i < count - 1) {
              await new Promise(resolve => setTimeout(resolve, delay))
            }
          }

          session.status = 'analyzing'
          session.analysis = analyzeTokens(session.tokens)
          session.status = 'complete'
        } catch (e) {
          session.status = 'error'
          session.error = e instanceof Error ? e.message : String(e)
        } finally {
          abortControllers.delete(id)
        }
      })()

      return { success: true, data: { sessionId: id, total: count } }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('sequencer:analyze', async (_event, params: { sessionId?: string; tokens?: string[] }) => {
    try {
      let tokens: string[]

      if (params?.tokens && Array.isArray(params.tokens)) {
        tokens = params.tokens
      } else if (params?.sessionId) {
        const session = sessions.get(params.sessionId)
        if (!session) return { success: false, error: 'Session not found' }
        tokens = session.tokens
      } else {
        return { success: false, error: 'Provide sessionId or tokens array' }
      }

      if (tokens.length === 0) return { success: false, error: 'No tokens to analyze' }

      const result = analyzeTokens(tokens)
      return { success: true, data: result }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('sequencer:status', async (_event, sessionId: string) => {
    try {
      const session = sessions.get(sessionId)
      if (!session) return { success: false, error: 'Session not found' }

      return {
        success: true,
        data: {
          id: session.id,
          status: session.status,
          progress: session.progress,
          total: session.total,
          tokensCollected: session.tokens.length,
          error: session.error,
          analysis: session.analysis
        }
      }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('sequencer:cancel', async (_event, sessionId: string) => {
    try {
      const controller = abortControllers.get(sessionId)
      if (controller) {
        controller.abort()
        abortControllers.delete(sessionId)
      }
      const session = sessions.get(sessionId)
      if (session) session.status = 'cancelled'
      return { success: true, data: undefined }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })
}
