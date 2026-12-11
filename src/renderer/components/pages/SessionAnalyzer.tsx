import React, { useState } from 'react'
import { KeyRound, Play, Shield, Cookie, Fingerprint, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react'
import { cn } from '../../lib/utils'

interface CookieAnalysis {
  name: string
  value: string
  domain: string
  path: string
  secure: boolean
  httpOnly: boolean
  sameSite: string
  expires: string
  issues: string[]
}

interface CsrfResult {
  hasToken: boolean
  tokenName: string
  tokenLocation: 'header' | 'body' | 'cookie' | 'none'
  sameSiteProtection: boolean
  doubleSubmit: boolean
  issues: string[]
}

interface TokenSample {
  value: string
  timestamp: string
}

type AnalysisTab = 'cookies' | 'csrf' | 'tokens'

export function SessionAnalyzer() {
  const [tab, setTab] = useState<AnalysisTab>('cookies')
  const [url, setUrl] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [cookies, setCookies] = useState<CookieAnalysis[]>([])
  const [csrf, setCsrf] = useState<CsrfResult | null>(null)
  const [tokenSamples, setTokenSamples] = useState<TokenSample[]>([])
  const [tokenUrl, setTokenUrl] = useState('')
  const [tokenExtract, setTokenExtract] = useState('Set-Cookie: session=([^;]+)')
  const [sampleCount, setSampleCount] = useState(20)
  const [collecting, setCollecting] = useState(false)
  const [tokenAnalysis, setTokenAnalysis] = useState<{ entropy: number; unique: number; predictable: boolean; avgLen: number } | null>(null)

  const analyzeCookies = async () => {
    if (!url) return
    setAnalyzing(true)
    setCookies([])
    try {
      const res = await window.omega.repeater.send({
        url, method: 'GET', headers: { 'User-Agent': 'HexForge/1.0' }, body: '', followRedirects: false
      })
      if (res.success && res.data) {
        const resp = res.data as any
        const hdrs = resp.headers || resp.responseHeaders || {}
        const setCookieHeaders: string[] = []
        for (const [k, v] of Object.entries(hdrs)) {
          if (k.toLowerCase() === 'set-cookie') {
            if (Array.isArray(v)) setCookieHeaders.push(...v)
            else setCookieHeaders.push(v as string)
          }
        }

        const analyzed: CookieAnalysis[] = setCookieHeaders.map(raw => {
          const parts = raw.split(';').map(p => p.trim())
          const [nameVal, ...attrs] = parts
          const eqIdx = nameVal.indexOf('=')
          const name = nameVal.substring(0, eqIdx)
          const value = nameVal.substring(eqIdx + 1)

          const attrMap: Record<string, string> = {}
          attrs.forEach(a => {
            const [ak, ...av] = a.split('=')
            attrMap[ak.toLowerCase().trim()] = av.join('=') || 'true'
          })

          const secure = 'secure' in attrMap
          const httpOnly = 'httponly' in attrMap
          const sameSite = attrMap['samesite'] || 'None'
          const expires = attrMap['expires'] || attrMap['max-age'] || 'Session'
          const domain = attrMap['domain'] || new URL(url).hostname
          const path = attrMap['path'] || '/'

          const issues: string[] = []
          if (!secure) issues.push('Missing Secure flag — cookie sent over HTTP')
          if (!httpOnly) issues.push('Missing HttpOnly flag — accessible via JavaScript')
          if (sameSite.toLowerCase() === 'none' && !secure) issues.push('SameSite=None without Secure is ignored by browsers')
          if (sameSite.toLowerCase() !== 'strict' && sameSite.toLowerCase() !== 'lax') issues.push(`SameSite=${sameSite} — vulnerable to CSRF`)
          if (value.length < 16) issues.push('Short value — may be predictable')
          if (/^[0-9]+$/.test(value)) issues.push('Numeric-only value — likely sequential/predictable')

          return { name, value, domain, path, secure, httpOnly, sameSite, expires, issues }
        })

        setCookies(analyzed)
      }
    } catch { /* ignore */ }
    setAnalyzing(false)
  }

  const analyzeCsrf = async () => {
    if (!url) return
    setAnalyzing(true)
    setCsrf(null)
    try {
      const res = await window.omega.repeater.send({
        url, method: 'GET', headers: { 'User-Agent': 'HexForge/1.0' }, body: '', followRedirects: true
      })
      if (res.success && res.data) {
        const resp = res.data as any
        const body = resp.body || resp.responseBody || ''
        const hdrs = resp.headers || resp.responseHeaders || {}

        const csrfPatterns = [
          /name=["']?(?:csrf|_csrf|csrftoken|_token|authenticity_token|__RequestVerificationToken)["']?\s+value=["']?([^"'\s>]+)/i,
          /name=["']?(?:csrf|_csrf|csrftoken|_token)["']?[^>]*>/i,
          /<meta\s+name=["']?csrf-token["']?\s+content=["']?([^"']+)/i,
        ]

        let hasToken = false
        let tokenName = ''
        let tokenLocation: CsrfResult['tokenLocation'] = 'none'

        for (const pattern of csrfPatterns) {
          const match = body.match(pattern)
          if (match) {
            hasToken = true
            tokenName = match[0].match(/name=["']?([^"'\s>]+)/)?.[1] || 'csrf-token'
            tokenLocation = 'body'
            break
          }
        }

        const csrfHeader = hdrs['x-csrf-token'] || hdrs['X-CSRF-Token'] || hdrs['x-xsrf-token']
        if (csrfHeader) { hasToken = true; tokenName = 'X-CSRF-Token'; tokenLocation = 'header' }

        const setCookie = Object.entries(hdrs).filter(([k]) => k.toLowerCase() === 'set-cookie').map(([, v]) => String(v)).join('; ')
        const sameSiteProtection = /samesite=(strict|lax)/i.test(setCookie)
        const doubleSubmit = /xsrf-token|csrf-token/i.test(setCookie) && hasToken

        const issues: string[] = []
        if (!hasToken) issues.push('No CSRF token found in HTML forms or response headers')
        if (!sameSiteProtection) issues.push('No SameSite cookie attribute for session cookies')
        if (!doubleSubmit && hasToken) issues.push('No double-submit cookie pattern detected')
        if (hasToken && tokenLocation === 'body') {
          const formAction = body.match(/<form[^>]*action=["']?([^"'\s>]+)/i)?.[1]
          if (formAction && formAction.startsWith('http://')) issues.push('Form submits to HTTP (not HTTPS)')
        }

        setCsrf({ hasToken, tokenName, tokenLocation, sameSiteProtection, doubleSubmit, issues })
      }
    } catch { /* ignore */ }
    setAnalyzing(false)
  }

  const collectTokens = async () => {
    if (!tokenUrl) return
    setCollecting(true)
    setTokenSamples([])
    setTokenAnalysis(null)
    const samples: TokenSample[] = []

    for (let i = 0; i < sampleCount; i++) {
      try {
        const res = await window.omega.repeater.send({
          url: tokenUrl, method: 'GET', headers: { 'User-Agent': 'HexForge/1.0' }, body: '', followRedirects: false
        })
        if (res.success && res.data) {
          const resp = res.data as any
          const allText = JSON.stringify(resp.headers || resp.responseHeaders || {}) + '\n' + (resp.body || resp.responseBody || '')
          const regex = new RegExp(tokenExtract)
          const match = allText.match(regex)
          if (match?.[1]) {
            samples.push({ value: match[1], timestamp: new Date().toISOString() })
            setTokenSamples([...samples])
          }
        }
      } catch { break }
    }

    if (samples.length >= 2) {
      const values = samples.map(s => s.value)
      const unique = new Set(values).size
      const avgLen = values.reduce((a, v) => a + v.length, 0) / values.length

      let totalChars = 0
      const freq: Record<string, number> = {}
      values.forEach(v => { for (const c of v) { freq[c] = (freq[c] || 0) + 1; totalChars++ } })
      let entropy = 0
      for (const count of Object.values(freq)) {
        const p = count / totalChars
        if (p > 0) entropy -= p * Math.log2(p)
      }

      const predictable = unique < values.length * 0.9 || entropy < 3

      setTokenAnalysis({ entropy: parseFloat(entropy.toFixed(3)), unique, predictable, avgLen: parseFloat(avgLen.toFixed(1)) })
    }

    setCollecting(false)
  }

  const tabs: { id: AnalysisTab; label: string; icon: React.ElementType }[] = [
    { id: 'cookies', label: 'Cookie Analyzer', icon: Cookie },
    { id: 'csrf', label: 'CSRF Checker', icon: Shield },
    { id: 'tokens', label: 'Token Predictor', icon: Fingerprint },
  ]

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <KeyRound size={16} className="text-accent" />
        <h1 className="text-sm font-semibold text-text-primary">Session Analyzer</h1>
        <div className="flex border border-border rounded-md overflow-hidden ml-4">
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={cn('flex items-center gap-1.5 px-3 py-1 text-xs font-medium transition-colors',
                tab === t.id ? 'bg-accent text-white' : 'bg-surface-2 text-text-muted hover:bg-surface-3')}>
              <t.icon size={12} /> {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="max-w-4xl space-y-4">
          {/* Cookie Analyzer Tab */}
          {tab === 'cookies' && (
            <>
              <div className="flex items-center gap-2">
                <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://target.com/login"
                  className="flex-1 px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
                  onKeyDown={(e) => e.key === 'Enter' && analyzeCookies()} />
                <button onClick={analyzeCookies} disabled={!url || analyzing}
                  className="flex items-center gap-1.5 px-4 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium disabled:opacity-40">
                  <Play size={12} /> {analyzing ? 'Analyzing...' : 'Analyze Cookies'}
                </button>
              </div>

              {cookies.length > 0 && (
                <div className="space-y-3">
                  {cookies.map((cookie, i) => (
                    <div key={i} className="bg-surface-1 border border-border rounded-lg p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <Cookie size={14} className="text-accent" />
                        <span className="text-sm font-semibold text-text-primary font-mono">{cookie.name}</span>
                        {cookie.issues.length === 0 && <CheckCircle2 size={14} className="text-green-400" />}
                        {cookie.issues.length > 0 && <AlertTriangle size={14} className="text-orange-400" />}
                      </div>
                      <div className="grid grid-cols-3 gap-3 mb-3">
                        {[
                          { label: 'Secure', pass: cookie.secure },
                          { label: 'HttpOnly', pass: cookie.httpOnly },
                          { label: 'SameSite', pass: cookie.sameSite.toLowerCase() === 'strict' || cookie.sameSite.toLowerCase() === 'lax' },
                        ].map(check => (
                          <div key={check.label} className={cn('flex items-center gap-1.5 px-2 py-1 rounded text-xs',
                            check.pass ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400')}>
                            {check.pass ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                            {check.label}: {check.pass ? 'Yes' : 'No'}
                          </div>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-2xs mb-2">
                        <div><span className="text-text-muted">Domain:</span> <span className="text-text-secondary font-mono">{cookie.domain}</span></div>
                        <div><span className="text-text-muted">Path:</span> <span className="text-text-secondary font-mono">{cookie.path}</span></div>
                        <div><span className="text-text-muted">SameSite:</span> <span className="text-text-secondary">{cookie.sameSite}</span></div>
                        <div><span className="text-text-muted">Expires:</span> <span className="text-text-secondary">{cookie.expires}</span></div>
                      </div>
                      {cookie.issues.length > 0 && (
                        <div className="space-y-1 mt-2">
                          {cookie.issues.map((issue, j) => (
                            <div key={j} className="flex items-start gap-1.5 text-2xs text-orange-400">
                              <AlertTriangle size={10} className="mt-0.5 flex-shrink-0" /> {issue}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {!analyzing && cookies.length === 0 && url && (
                <div className="text-center text-xs text-text-muted py-8">No cookies found in the response. Try a login page.</div>
              )}
            </>
          )}

          {/* CSRF Checker Tab */}
          {tab === 'csrf' && (
            <>
              <div className="flex items-center gap-2">
                <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://target.com/form"
                  className="flex-1 px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
                  onKeyDown={(e) => e.key === 'Enter' && analyzeCsrf()} />
                <button onClick={analyzeCsrf} disabled={!url || analyzing}
                  className="flex items-center gap-1.5 px-4 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium disabled:opacity-40">
                  <Play size={12} /> {analyzing ? 'Checking...' : 'Check CSRF'}
                </button>
              </div>

              {csrf && (
                <div className="bg-surface-1 border border-border rounded-lg p-4 space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: 'CSRF Token', pass: csrf.hasToken, detail: csrf.hasToken ? `${csrf.tokenName} (${csrf.tokenLocation})` : 'Not found' },
                      { label: 'SameSite Protection', pass: csrf.sameSiteProtection, detail: csrf.sameSiteProtection ? 'Yes' : 'No' },
                      { label: 'Double Submit', pass: csrf.doubleSubmit, detail: csrf.doubleSubmit ? 'Yes' : 'No' },
                    ].map(c => (
                      <div key={c.label} className={cn('p-3 rounded-lg border', c.pass ? 'border-green-500/30 bg-green-500/5' : 'border-red-500/30 bg-red-500/5')}>
                        <div className="flex items-center gap-1.5 mb-1">
                          {c.pass ? <CheckCircle2 size={14} className="text-green-400" /> : <XCircle size={14} className="text-red-400" />}
                          <span className="text-xs font-medium text-text-primary">{c.label}</span>
                        </div>
                        <span className="text-2xs text-text-muted">{c.detail}</span>
                      </div>
                    ))}
                  </div>
                  {csrf.issues.length > 0 && (
                    <div className="space-y-1">
                      <h3 className="text-xs font-semibold text-text-primary">Issues</h3>
                      {csrf.issues.map((issue, i) => (
                        <div key={i} className="flex items-start gap-1.5 text-xs text-orange-400">
                          <AlertTriangle size={12} className="mt-0.5 flex-shrink-0" /> {issue}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Token Predictor Tab */}
          {tab === 'tokens' && (
            <>
              <div className="bg-surface-1 border border-border rounded-lg p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <input value={tokenUrl} onChange={(e) => setTokenUrl(e.target.value)} placeholder="https://target.com/login"
                    className="flex-1 px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent" />
                  <input type="number" value={sampleCount} onChange={(e) => setSampleCount(parseInt(e.target.value) || 20)} min={2} max={200}
                    className="w-20 px-2 py-1.5 bg-surface-2 border border-border rounded-md text-xs text-text-primary focus:outline-none focus:border-accent" />
                  <button onClick={collectTokens} disabled={!tokenUrl || collecting}
                    className="flex items-center gap-1.5 px-4 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium disabled:opacity-40">
                    <Play size={12} /> {collecting ? `Collecting (${tokenSamples.length}/${sampleCount})...` : 'Collect'}
                  </button>
                </div>
                <div>
                  <label className="text-2xs text-text-muted mb-1 block">Token Extraction Regex (capture group 1)</label>
                  <input value={tokenExtract} onChange={(e) => setTokenExtract(e.target.value)}
                    className="w-full px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs font-mono text-text-primary focus:outline-none focus:border-accent" />
                </div>
              </div>

              {tokenAnalysis && (
                <div className="grid grid-cols-4 gap-3">
                  {[
                    { label: 'Samples', value: tokenSamples.length },
                    { label: 'Unique', value: tokenAnalysis.unique },
                    { label: 'Entropy', value: `${tokenAnalysis.entropy} bits/char` },
                    { label: 'Predictable', value: tokenAnalysis.predictable ? 'YES' : 'No', color: tokenAnalysis.predictable ? 'text-red-400' : 'text-green-400' },
                  ].map(s => (
                    <div key={s.label} className="bg-surface-1 border border-border rounded-lg p-3">
                      <span className="text-2xs text-text-muted">{s.label}</span>
                      <div className={cn('text-sm font-bold mt-0.5', (s as any).color || 'text-text-primary')}>{s.value}</div>
                    </div>
                  ))}
                </div>
              )}

              {tokenSamples.length > 0 && (
                <div className="bg-surface-1 border border-border rounded-lg p-4">
                  <h3 className="text-xs font-semibold text-text-primary mb-2">Collected Tokens ({tokenSamples.length})</h3>
                  <div className="max-h-48 overflow-y-auto space-y-0.5">
                    {tokenSamples.map((s, i) => (
                      <div key={i} className="flex items-center gap-2 px-2 py-0.5 bg-surface-2 rounded text-2xs font-mono">
                        <span className="text-text-muted w-6">{i + 1}</span>
                        <span className="text-text-primary flex-1 truncate">{s.value}</span>
                        <span className="text-text-muted">{new Date(s.timestamp).toLocaleTimeString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
