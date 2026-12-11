import React, { useState } from 'react'
import { MousePointer2, Play, Shield, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react'
import { cn } from '../../lib/utils'

interface ClickjackResult {
  url: string
  xFrameOptions: string | null
  cspFrameAncestors: string | null
  frameable: boolean
  verdict: 'vulnerable' | 'protected' | 'partial'
  details: string[]
}

export function Clickjacking() {
  const [url, setUrl] = useState('')
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<ClickjackResult | null>(null)

  const handleTest = async () => {
    if (!url) return
    setTesting(true)
    setResult(null)
    try {
      // Use the repeater engine to send a request and inspect headers
      const res = await window.omega.repeater.send({
        method: 'GET',
        url,
        headers: 'User-Agent: HexForge/0.1\nAccept: text/html',
        body: null
      })

      if (res.success && res.data) {
        const data = res.data as any
        const headers = data.headers || ''
        const headerMap: Record<string, string> = {}
        if (typeof headers === 'string') {
          headers.split('\n').forEach((line: string) => {
            const [k, ...v] = line.split(':')
            if (k) headerMap[k.trim().toLowerCase()] = v.join(':').trim()
          })
        } else if (typeof headers === 'object') {
          Object.entries(headers).forEach(([k, v]) => { headerMap[k.toLowerCase()] = String(v) })
        }

        const xfo = headerMap['x-frame-options'] || null
        const csp = headerMap['content-security-policy'] || null
        let cspFrameAncestors: string | null = null
        if (csp) {
          const match = csp.match(/frame-ancestors\s+([^;]+)/)
          if (match) cspFrameAncestors = match[1].trim()
        }

        const details: string[] = []
        let verdict: 'vulnerable' | 'protected' | 'partial' = 'vulnerable'

        if (xfo) {
          const upper = xfo.toUpperCase()
          if (upper === 'DENY') { verdict = 'protected'; details.push('X-Frame-Options: DENY prevents all framing') }
          else if (upper === 'SAMEORIGIN') { verdict = 'partial'; details.push('X-Frame-Options: SAMEORIGIN allows same-origin framing') }
          else { details.push(`X-Frame-Options present but value "${xfo}" may not fully protect`) }
        } else {
          details.push('X-Frame-Options header is not set')
        }

        if (cspFrameAncestors) {
          if (cspFrameAncestors === "'none'") { verdict = 'protected'; details.push("CSP frame-ancestors 'none' blocks all framing") }
          else if (cspFrameAncestors === "'self'") {
            verdict = verdict === 'vulnerable' ? 'partial' : verdict
            details.push("CSP frame-ancestors 'self' allows same-origin framing")
          }
          else { details.push(`CSP frame-ancestors: ${cspFrameAncestors}`) }
        } else {
          details.push('CSP frame-ancestors directive is not set')
        }

        if (!xfo && !cspFrameAncestors) {
          details.push('No framing protection detected - page may be frameable by any origin')
        }

        setResult({
          url,
          xFrameOptions: xfo,
          cspFrameAncestors,
          frameable: verdict === 'vulnerable',
          verdict,
          details
        })
      }
    } catch { /* handled */ }
    setTesting(false)
  }

  const verdictConfig = {
    vulnerable: { icon: XCircle, color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/30', label: 'Vulnerable' },
    protected: { icon: CheckCircle2, color: 'text-green-400', bg: 'bg-green-500/10 border-green-500/30', label: 'Protected' },
    partial: { icon: AlertTriangle, color: 'text-yellow-400', bg: 'bg-yellow-500/10 border-yellow-500/30', label: 'Partial Protection' }
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 p-3 border-b border-border bg-surface-1">
        <MousePointer2 size={16} className="text-accent" />
        <h1 className="text-sm font-semibold text-text-primary">Clickjacking Tester</h1>
      </div>

      <div className="flex items-center gap-2 p-3 border-b border-border bg-surface-1">
        <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://target.example.com"
          className="flex-1 px-3 py-1.5 bg-surface-2 border border-border rounded-md text-xs font-mono text-text-primary placeholder-text-muted focus:outline-none focus:border-accent"
          onKeyDown={(e) => e.key === 'Enter' && handleTest()} />
        <button onClick={handleTest} disabled={!url || testing}
          className="flex items-center gap-1.5 px-4 py-1.5 bg-accent hover:bg-accent-hover text-white rounded-md text-xs font-medium transition-colors disabled:opacity-40">
          <Play size={12} /> {testing ? 'Testing...' : 'Test'}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-2xl space-y-6">
          {result ? (
            <>
              {/* Verdict */}
              {(() => {
                const vc = verdictConfig[result.verdict]
                return (
                  <div className={cn('border rounded-lg p-4 flex items-center gap-3', vc.bg)}>
                    <vc.icon size={24} className={vc.color} />
                    <div>
                      <div className={cn('text-sm font-bold', vc.color)}>{vc.label}</div>
                      <div className="text-xs text-text-secondary mt-0.5">{result.url}</div>
                    </div>
                  </div>
                )
              })()}

              {/* Headers */}
              <div className="bg-surface-1 border border-border rounded-lg p-4 space-y-3">
                <h3 className="text-xs font-semibold text-text-primary">Header Analysis</h3>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between p-2 bg-surface-2 rounded">
                    <span className="text-text-secondary font-mono">X-Frame-Options</span>
                    <span className={cn('font-medium', result.xFrameOptions ? 'text-text-primary' : 'text-red-400')}>
                      {result.xFrameOptions || 'Not set'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2 bg-surface-2 rounded">
                    <span className="text-text-secondary font-mono">CSP frame-ancestors</span>
                    <span className={cn('font-medium', result.cspFrameAncestors ? 'text-text-primary' : 'text-red-400')}>
                      {result.cspFrameAncestors || 'Not set'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Details */}
              <div className="bg-surface-1 border border-border rounded-lg p-4">
                <h3 className="text-xs font-semibold text-text-primary mb-2">Details</h3>
                <ul className="space-y-1">
                  {result.details.map((d, i) => (
                    <li key={i} className="text-xs text-text-secondary flex items-start gap-2">
                      <span className="text-text-muted mt-0.5">•</span> {d}
                    </li>
                  ))}
                </ul>
              </div>
            </>
          ) : (
            <div className="text-center py-16">
              <MousePointer2 size={32} className="text-text-muted mx-auto mb-3 opacity-30" />
              <p className="text-sm text-text-muted mb-1">Clickjacking Assessment Tool</p>
              <p className="text-2xs text-text-muted">Enter a URL to check for clickjacking protection headers</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
