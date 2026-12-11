import { ipcMain } from 'electron'
import { sendHttpRequest } from './http-client'
import type { HttpRequest } from './http-client'

interface CookieAnalysis {
  name: string
  value: string
  secure: boolean
  httpOnly: boolean
  sameSite: string | null
  expires: string | null
  maxAge: number | null
  domain: string | null
  path: string | null
  issues: string[]
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info'
}

interface CSRFResult {
  url: string
  protected: boolean
  checks: {
    hasCSRFToken: boolean
    tokenLocations: string[]
    sameSiteCookies: boolean
    customHeaders: boolean
    refererValidation: 'unknown' | 'present' | 'absent'
  }
  issues: string[]
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info'
}

interface TokenPrediction {
  predictable: boolean
  confidence: number
  patterns: string[]
  entropy: number
  details: string
  tokens: string[]
}

function parseCookies(setCookieHeaders: string): CookieAnalysis[] {
  const results: CookieAnalysis[] = []
  const cookies = setCookieHeaders.split(/,(?=\s*[a-zA-Z_][a-zA-Z0-9_]*=)/)

  for (const raw of cookies) {
    const trimmed = raw.trim()
    if (!trimmed) continue

    const parts = trimmed.split(';').map(p => p.trim())
    const nameValue = parts[0]
    const eqIdx = nameValue.indexOf('=')
    if (eqIdx < 0) continue

    const name = nameValue.slice(0, eqIdx).trim()
    const value = nameValue.slice(eqIdx + 1).trim()

    const cookie: CookieAnalysis = {
      name, value, secure: false, httpOnly: false, sameSite: null,
      expires: null, maxAge: null, domain: null, path: null,
      issues: [], severity: 'info'
    }

    for (let i = 1; i < parts.length; i++) {
      const attr = parts[i].toLowerCase()
      if (attr === 'secure') cookie.secure = true
      else if (attr === 'httponly') cookie.httpOnly = true
      else if (attr.startsWith('samesite=')) cookie.sameSite = parts[i].split('=')[1]?.trim() || null
      else if (attr.startsWith('expires=')) cookie.expires = parts[i].split('=').slice(1).join('=').trim()
      else if (attr.startsWith('max-age=')) cookie.maxAge = parseInt(parts[i].split('=')[1] || '0', 10)
      else if (attr.startsWith('domain=')) cookie.domain = parts[i].split('=')[1]?.trim() || null
      else if (attr.startsWith('path=')) cookie.path = parts[i].split('=')[1]?.trim() || null
    }

    const isSession = /sess|token|auth|jwt|sid|csrf|xsrf/i.test(name)

    if (!cookie.secure) {
      cookie.issues.push(`Missing Secure flag${isSession ? ' on session cookie' : ''}`)
    }
    if (!cookie.httpOnly && isSession) {
      cookie.issues.push('Missing HttpOnly flag on session cookie — vulnerable to XSS cookie theft')
    }
    if (!cookie.sameSite || cookie.sameSite.toLowerCase() === 'none') {
      cookie.issues.push(`SameSite=${cookie.sameSite || 'not set'} — may be sent in cross-site requests (CSRF risk)`)
    }
    if (cookie.domain && cookie.domain.startsWith('.')) {
      cookie.issues.push(`Overly broad domain scope: ${cookie.domain}`)
    }
    if (cookie.path === '/') {
      // common and usually fine, only note if session cookie
    }
    if (!cookie.expires && !cookie.maxAge && isSession) {
      cookie.issues.push('Session cookie with no explicit expiry — persists until browser close')
    }
    if (cookie.maxAge && cookie.maxAge > 86400 * 365) {
      cookie.issues.push(`Very long max-age (${Math.round(cookie.maxAge / 86400)} days)`)
    }

    if (cookie.issues.some(i => i.includes('HttpOnly') || i.includes('Secure'))) {
      cookie.severity = isSession ? 'high' : 'medium'
    } else if (cookie.issues.some(i => i.includes('SameSite'))) {
      cookie.severity = 'medium'
    } else if (cookie.issues.length > 0) {
      cookie.severity = 'low'
    }

    results.push(cookie)
  }

  return results
}

function shannonEntropy(str: string): number {
  if (str.length === 0) return 0
  const freq: Record<string, number> = {}
  for (const c of str) freq[c] = (freq[c] || 0) + 1
  let entropy = 0
  for (const count of Object.values(freq)) {
    const p = count / str.length
    if (p > 0) entropy -= p * Math.log2(p)
  }
  return entropy
}

export function registerSessionHandlers(): void {
  ipcMain.handle('session:analyze-cookies', async (_event, url: string) => {
    try {
      if (!url) return { success: false, error: 'URL is required' }

      const response = await sendHttpRequest(
        { method: 'GET', url, headers: {}, body: null },
        { timeout: 15000, followRedirects: false, rejectUnauthorized: false }
      )

      const setCookie = response.headers['set-cookie'] || ''
      if (!setCookie) {
        return { success: true, data: { url, cookies: [], message: 'No Set-Cookie headers in response' } }
      }

      const cookies = parseCookies(setCookie)
      const totalIssues = cookies.reduce((sum, c) => sum + c.issues.length, 0)

      return {
        success: true,
        data: {
          url,
          statusCode: response.statusCode,
          cookies,
          totalCookies: cookies.length,
          totalIssues,
          overallSeverity: cookies.some(c => c.severity === 'critical') ? 'critical'
            : cookies.some(c => c.severity === 'high') ? 'high'
            : cookies.some(c => c.severity === 'medium') ? 'medium'
            : cookies.some(c => c.severity === 'low') ? 'low' : 'info'
        }
      }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('session:csrf-check', async (_event, params: { url: string; method?: string }) => {
    try {
      if (!params?.url) return { success: false, error: 'URL is required' }

      const response = await sendHttpRequest(
        { method: params.method || 'GET', url: params.url, headers: {}, body: null },
        { timeout: 15000, followRedirects: true, rejectUnauthorized: false }
      )

      const body = response.body.toLowerCase()
      const result: CSRFResult = {
        url: params.url,
        protected: false,
        checks: {
          hasCSRFToken: false,
          tokenLocations: [],
          sameSiteCookies: false,
          customHeaders: false,
          refererValidation: 'unknown'
        },
        issues: [],
        severity: 'info'
      }

      // Check for CSRF tokens in HTML forms
      const csrfPatterns = [
        /name=["']?(?:csrf|_csrf|csrfmiddlewaretoken|_token|authenticity_token|__RequestVerificationToken|anti-forgery|xsrf|_xsrf)["']?/gi,
        /name=["']?(?:__VIEWSTATE|__EVENTVALIDATION)["']?/gi,
        /<meta\s+name=["']?(?:csrf-token|csrf-param|_csrf)["']?/gi
      ]

      for (const pattern of csrfPatterns) {
        const matches = body.match(pattern)
        if (matches) {
          result.checks.hasCSRFToken = true
          for (const m of matches) result.checks.tokenLocations.push(m)
        }
      }

      // Check for CSRF token in headers (X-CSRF-Token, X-XSRF-TOKEN)
      const csrfHeaders = ['x-csrf-token', 'x-xsrf-token', 'x-requested-with']
      for (const h of csrfHeaders) {
        if (response.headers[h]) {
          result.checks.customHeaders = true
          result.checks.tokenLocations.push(`Header: ${h}`)
        }
      }

      // Check SameSite on cookies
      const setCookie = response.headers['set-cookie'] || ''
      if (setCookie) {
        const cookies = parseCookies(setCookie)
        const sessionCookies = cookies.filter(c => /sess|token|auth|sid/i.test(c.name))
        result.checks.sameSiteCookies = sessionCookies.some(c =>
          c.sameSite && c.sameSite.toLowerCase() !== 'none'
        )
      }

      // Analyze forms for missing CSRF tokens
      const formMatches = body.match(/<form[^>]*>/gi) || []
      const postForms = formMatches.filter(f => /method=["']?post/i.test(f))
      if (postForms.length > 0 && !result.checks.hasCSRFToken) {
        result.issues.push(`${postForms.length} POST form(s) found without CSRF token`)
      }

      result.protected = result.checks.hasCSRFToken || result.checks.sameSiteCookies || result.checks.customHeaders

      if (!result.protected) {
        result.issues.push('No CSRF protection detected — forms may be vulnerable to cross-site request forgery')
        result.severity = 'high'
      } else if (!result.checks.hasCSRFToken && result.checks.sameSiteCookies) {
        result.issues.push('CSRF protection relies solely on SameSite cookies — older browsers may not enforce')
        result.severity = 'medium'
      } else {
        result.severity = 'info'
      }

      return { success: true, data: result }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('session:token-predict', async (_event, params: {
    request: HttpRequest
    extraction: { type: 'header' | 'cookie' | 'regex'; name?: string; pattern?: string }
    count?: number
    delay?: number
  }) => {
    try {
      if (!params?.request?.url) return { success: false, error: 'Request URL is required' }
      if (!params?.extraction?.type) return { success: false, error: 'Extraction config is required' }

      const count = Math.min(params.count || 20, 100)
      const delay = params.delay || 100
      const tokens: string[] = []

      for (let i = 0; i < count; i++) {
        try {
          const response = await sendHttpRequest(params.request, {
            timeout: 15000, followRedirects: true, rejectUnauthorized: false
          })

          const setCookie = response.headers['set-cookie'] || ''
          let token: string | null = null

          switch (params.extraction.type) {
            case 'header': {
              const name = (params.extraction.name || '').toLowerCase()
              for (const [k, v] of Object.entries(response.headers)) {
                if (k.toLowerCase() === name) { token = v; break }
              }
              break
            }
            case 'cookie': {
              const name = params.extraction.name || ''
              const escName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
              const m = setCookie.match(new RegExp(`(?:^|[;,]\\s*)${escName}=([^;,]+)`))
              token = m ? m[1] : null
              break
            }
            case 'regex': {
              if (params.extraction.pattern) {
                const m = response.body.match(new RegExp(params.extraction.pattern))
                token = m ? (m[1] || m[0]) : null
              }
              break
            }
          }

          if (token) tokens.push(token)
        } catch {
          // skip failed requests
        }

        if (delay > 0 && i < count - 1) {
          await new Promise(resolve => setTimeout(resolve, delay))
        }
      }

      if (tokens.length < 2) {
        return { success: true, data: { predictable: false, confidence: 0, patterns: [], entropy: 0, details: 'Insufficient tokens collected', tokens } }
      }

      const result: TokenPrediction = { predictable: false, confidence: 0, patterns: [], entropy: 0, details: '', tokens }

      // Check entropy
      const avgEntropy = tokens.reduce((sum, t) => sum + shannonEntropy(t), 0) / tokens.length
      result.entropy = Math.round(avgEntropy * 1000) / 1000

      // Check for sequential/incremental patterns
      const numericTokens = tokens.map(t => parseInt(t, 10)).filter(n => !isNaN(n))
      if (numericTokens.length === tokens.length && numericTokens.length >= 2) {
        const diffs = []
        for (let i = 1; i < numericTokens.length; i++) diffs.push(numericTokens[i] - numericTokens[i - 1])
        const allSameDiff = diffs.every(d => d === diffs[0])
        if (allSameDiff) {
          result.predictable = true
          result.confidence = 95
          result.patterns.push(`Sequential increment by ${diffs[0]}`)
        }
      }

      // Check for timestamp-based patterns
      const now = Math.floor(Date.now() / 1000)
      const timestampTokens = tokens.map(t => parseInt(t, 10) || parseInt(t, 16)).filter(n => n > now - 86400 * 365 && n < now + 86400)
      if (timestampTokens.length > tokens.length * 0.8) {
        result.predictable = true
        result.confidence = Math.max(result.confidence, 80)
        result.patterns.push('Tokens appear to be timestamp-based')
      }

      // Check for identical tokens
      const unique = new Set(tokens)
      if (unique.size === 1) {
        result.predictable = true
        result.confidence = 100
        result.patterns.push('All tokens are identical')
      } else if (unique.size < tokens.length * 0.5) {
        result.patterns.push(`Low uniqueness: ${unique.size}/${tokens.length} unique tokens`)
        result.confidence = Math.max(result.confidence, 60)
      }

      // Check for low entropy
      if (avgEntropy < 2.0) {
        result.predictable = true
        result.confidence = Math.max(result.confidence, 70)
        result.patterns.push(`Very low entropy: ${result.entropy} bits`)
      } else if (avgEntropy < 4.0) {
        result.patterns.push(`Low entropy: ${result.entropy} bits`)
        result.confidence = Math.max(result.confidence, 40)
      }

      // Check for common prefix/suffix
      if (tokens.length >= 2) {
        let commonPrefix = ''
        for (let i = 0; i < tokens[0].length; i++) {
          if (tokens.every(t => t[i] === tokens[0][i])) commonPrefix += tokens[0][i]
          else break
        }
        if (commonPrefix.length > tokens[0].length * 0.5 && commonPrefix.length > 3) {
          result.patterns.push(`Common prefix: "${commonPrefix}" (${Math.round(commonPrefix.length / tokens[0].length * 100)}% of token)`)
        }
      }

      if (!result.predictable && result.patterns.length === 0) {
        result.details = `Tokens appear random with ${result.entropy} bits entropy per token`
      } else {
        result.details = `Found ${result.patterns.length} predictability pattern(s) with ${result.confidence}% confidence`
        if (!result.predictable) result.predictable = result.confidence > 50
      }

      return { success: true, data: result }
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) }
    }
  })
}
